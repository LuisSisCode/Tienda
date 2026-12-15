<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            // 1. Crear funciones PL/pgSQL
            DB::unprepared("
                CREATE OR REPLACE FUNCTION public.fn_es_admin(p_id_usuario integer) RETURNS boolean
                    LANGUAGE sql STABLE
                    AS $$
                  SELECT EXISTS (
                    SELECT 1
                    FROM usuario_rol ur
                    JOIN roles r ON r.id_rol = ur.id_rol
                    WHERE ur.id_usuario = p_id_usuario
                      AND r.nombre ILIKE 'administrador'
                  );
                $$;
            ");

            DB::unprepared("
                CREATE OR REPLACE FUNCTION public.fn_set_actualizado_en() RETURNS trigger
                    LANGUAGE plpgsql
                    AS $$
                BEGIN
                  NEW.actualizado_en = now();
                  RETURN NEW;
                END;
                $$;
            ");

            DB::unprepared("
                CREATE OR REPLACE FUNCTION public.fn_revertir_detalle_venta(p_id_detalle_v integer, p_id_usuario_admin integer, p_motivo character varying DEFAULT NULL::character varying) RETURNS void
                    LANGUAGE plpgsql
                    AS $$
                DECLARE
                  v_id_variante  INTEGER;
                  v_id_pieza     INTEGER;
                  v_subtotal     NUMERIC(10,2);
                  v_id_venta     INTEGER;
                  v_anulado      BOOLEAN;
                  v_id_cat       SMALLINT;
                  v_restantes    INTEGER;
                BEGIN
                  IF NOT fn_es_admin(p_id_usuario_admin) THEN
                    RAISE EXCEPTION 'El usuario % no tiene permiso de administrador para revertir ventas', p_id_usuario_admin;
                  END IF;

                  SELECT id_variante, id_pieza, subtotal, id_venta, anulado
                    INTO v_id_variante, v_id_pieza, v_subtotal, v_id_venta, v_anulado
                  FROM detalle_venta
                  WHERE id_detalle_v = p_id_detalle_v
                  FOR UPDATE;

                  IF NOT FOUND THEN
                    RAISE EXCEPTION 'No existe el detalle de venta %', p_id_detalle_v;
                  END IF;

                  IF v_anulado THEN
                    RAISE EXCEPTION 'El detalle de venta % ya fue revertido', p_id_detalle_v;
                  END IF;

                  -- 1) Repone stock
                  IF v_id_variante IS NOT NULL THEN
                    UPDATE variantes_producto SET stock_actual = stock_actual + 1
                    WHERE id_variante = v_id_variante;
                  ELSIF v_id_pieza IS NOT NULL THEN
                    UPDATE piezas_unicas SET estado = 'disponible' WHERE id_pieza = v_id_pieza;
                  END IF;

                  -- 2) Egreso de caja
                  SELECT id_movimiento INTO v_id_cat FROM categoria_financiero WHERE nombre = 'Devoluciones y Cambios';
                  IF v_id_cat IS NULL THEN
                    RAISE EXCEPTION 'No existe la categoría financiera \"Devoluciones y Cambios\"';
                  END IF;

                  INSERT INTO movimiento_financiero (id_movimiento, id_usuario, id_venta, monto, descripcion)
                  VALUES (v_id_cat, p_id_usuario_admin, v_id_venta, v_subtotal,
                          'Reversión de venta (detalle_venta ' || p_id_detalle_v || ')' ||
                          CASE WHEN p_motivo IS NOT NULL THEN ': ' || p_motivo ELSE '' END);

                  -- 3) Marca la línea como anulada
                  UPDATE detalle_venta
                     SET anulado = true,
                         fecha_anulacion = now(),
                         id_usuario_anulacion = p_id_usuario_admin,
                         motivo_anulacion = p_motivo
                   WHERE id_detalle_v = p_id_detalle_v;

                  -- 4) Si ya no quedan líneas activas, anula la venta completa
                  SELECT COUNT(*) INTO v_restantes
                  FROM detalle_venta
                  WHERE id_venta = v_id_venta AND anulado = false;

                  IF v_restantes = 0 THEN
                    UPDATE ventas SET estado = 'anulada'::public.estado_venta WHERE id_venta = v_id_venta;
                  END IF;

                  -- 5) Auditoría
                  INSERT INTO auditoria (id_usuario, tabla_afectada, id_registro, accion, datos_despues)
                  VALUES (p_id_usuario_admin, 'detalle_venta', p_id_detalle_v, 'REVERTIR',
                          jsonb_build_object('id_venta', v_id_venta, 'motivo', p_motivo));
                END;
                $$;
            ");

            DB::unprepared("
                CREATE OR REPLACE FUNCTION public.fn_revertir_venta(p_id_venta integer, p_id_usuario_admin integer, p_motivo character varying DEFAULT NULL::character varying) RETURNS void
                    LANGUAGE plpgsql
                    AS $$
                DECLARE
                  v_estado   public.estado_venta;
                  v_detalle  RECORD;
                BEGIN
                  IF NOT fn_es_admin(p_id_usuario_admin) THEN
                    RAISE EXCEPTION 'El usuario % no tiene permiso de administrador para revertir ventas', p_id_usuario_admin;
                  END IF;

                  SELECT estado INTO v_estado FROM ventas WHERE id_venta = p_id_venta FOR UPDATE;

                  IF NOT FOUND THEN
                    RAISE EXCEPTION 'No existe la venta %', p_id_venta;
                  END IF;

                  IF v_estado = 'anulada'::public.estado_venta THEN
                    RAISE EXCEPTION 'La venta % ya está anulada', p_id_venta;
                  END IF;

                  FOR v_detalle IN
                    SELECT id_detalle_v FROM detalle_venta
                    WHERE id_venta = p_id_venta AND anulado = false
                  LOOP
                    PERFORM fn_revertir_detalle_venta(v_detalle.id_detalle_v, p_id_usuario_admin, p_motivo);
                  END LOOP;

                  UPDATE ventas SET estado = 'anulada'::public.estado_venta WHERE id_venta = p_id_venta AND estado <> 'anulada'::public.estado_venta;
                END;
                $$;
            ");

            // 2. Crear Vistas
            DB::statement("
                CREATE OR REPLACE VIEW public.vw_libro_caja AS
                 SELECT mf.id_financiero,
                    mf.fecha,
                    cf.nombre AS categoria,
                    cf.tipo,
                    cf.clasificacion,
                    mf.descripcion,
                    mf.monto,
                    mf.id_venta,
                    mf.id_alquiler
                   FROM (public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON ((cf.id_movimiento = mf.id_movimiento)));
            ");

            DB::statement("
                CREATE OR REPLACE VIEW public.vw_movimientos_por_categoria AS
                 SELECT cf.nombre AS categoria,
                    cf.tipo,
                    (date_trunc('month'::text, mf.fecha))::date AS mes,
                    sum(mf.monto) AS total
                   FROM (public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON ((cf.id_movimiento = mf.id_movimiento)))
                  GROUP BY cf.nombre, cf.tipo, ((date_trunc('month'::text, mf.fecha))::date);
            ");

            DB::statement("
                CREATE OR REPLACE VIEW public.vw_resumen_financiero_mensual AS
                 SELECT (date_trunc('month'::text, mf.fecha))::date AS mes,
                    sum(mf.monto) FILTER (WHERE ((cf.tipo)::text = 'ingreso'::text)) AS ingresos_totales,
                    sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'corriente'::text)) AS gastos_corrientes,
                    sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'no_corriente'::text)) AS gastos_no_corrientes,
                    sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'retiro_personal'::text)) AS retiros_personales,
                    (COALESCE(sum(mf.monto) FILTER (WHERE ((cf.tipo)::text = 'ingreso'::text)), (0)::numeric) - COALESCE(sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'corriente'::text)), (0)::numeric)) AS utilidad_operativa,
                    ((COALESCE(sum(mf.monto) FILTER (WHERE ((cf.tipo)::text = 'ingreso'::text)), (0)::numeric) - COALESCE(sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'corriente'::text)), (0)::numeric)) - COALESCE(sum(mf.monto) FILTER (WHERE ((cf.clasificacion)::text = 'no_corriente'::text)), (0)::numeric)) AS utilidad_neta_negocio
                   FROM (public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON ((cf.id_movimiento = mf.id_movimiento)))
                  GROUP BY ((date_trunc('month'::text, mf.fecha))::date)
                  ORDER BY ((date_trunc('month'::text, mf.fecha))::date);
            ");

            // 3. Crear Vista Materializada
            DB::statement("
                CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_catalogo_web AS
                 SELECT p.id_producto,
                    p.nombre_p,
                    p.descripcion,
                    p.tipo_manejo,
                    ci.nombre AS categoria,
                    inv.nombre AS inventario,
                    p.precio_venta_base,
                    p.permite_alquiler,
                    p.precio_alquiler_base,
                    f.url AS foto_principal,
                        CASE
                            WHEN ((p.tipo_manejo)::text = 'stock'::text) THEN (EXISTS ( SELECT 1
                               FROM public.variantes_producto v
                              WHERE ((v.id_producto = p.id_producto) AND (v.stock_actual > 0) AND v.activo)))
                            ELSE (EXISTS ( SELECT 1
                               FROM public.piezas_unicas pu
                              WHERE ((pu.id_producto = p.id_producto) AND ((pu.estado)::text = 'disponible'::text))))
                        END AS disponible
                   FROM (((public.productos p
                     JOIN public.categoria_inventarios ci ON ((ci.id_categoria = p.id_categoria)))
                     JOIN public.inventarios inv ON ((inv.id_inventario = ci.id_inventario)))
                     LEFT JOIN public.fotos_producto f ON (((f.id_producto = p.id_producto) AND (f.es_principal = true))))
                  WHERE (p.activo = true)
                  WITH NO DATA;
            ");
        }
    }

    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("DROP MATERIALIZED VIEW IF EXISTS public.mv_catalogo_web;");
            DB::statement("DROP VIEW IF EXISTS public.vw_resumen_financiero_mensual;");
            DB::statement("DROP VIEW IF EXISTS public.vw_movimientos_por_categoria;");
            DB::statement("DROP VIEW IF EXISTS public.vw_libro_caja;");
            DB::statement("DROP FUNCTION IF EXISTS public.fn_revertir_venta;");
            DB::statement("DROP FUNCTION IF EXISTS public.fn_revertir_detalle_venta;");
            DB::statement("DROP FUNCTION IF EXISTS public.fn_set_actualizado_en;");
            DB::statement("DROP FUNCTION IF EXISTS public.fn_es_admin;");
        }
    }
};
