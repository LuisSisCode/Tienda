<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS public.mv_catalogo_web CASCADE;');

        DB::statement("
            CREATE MATERIALIZED VIEW public.mv_catalogo_web AS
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
                p.creado_en,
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
              WHERE (p.activo = true AND ci.activo = true AND inv.activo = true)
              WITH NO DATA;
        ");

        DB::statement("CREATE UNIQUE INDEX idx_mv_catalogo_web_id ON public.mv_catalogo_web (id_producto);");
        DB::statement("CREATE INDEX idx_mv_catalogo_web_inventario ON public.mv_catalogo_web (inventario);");
        DB::statement("CREATE INDEX idx_mv_catalogo_web_categoria ON public.mv_catalogo_web (categoria);");
        DB::statement("CREATE INDEX idx_mv_catalogo_nombre_trgm ON public.mv_catalogo_web USING gin (nombre_p public.gin_trgm_ops);");
        DB::statement("CREATE INDEX idx_mv_catalogo_desc_trgm ON public.mv_catalogo_web USING gin (descripcion public.gin_trgm_ops);");

        DB::statement("REFRESH MATERIALIZED VIEW public.mv_catalogo_web;");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS public.mv_catalogo_web CASCADE;');

        DB::statement("
            CREATE MATERIALIZED VIEW public.mv_catalogo_web AS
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
                p.creado_en,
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

        DB::statement("CREATE UNIQUE INDEX idx_mv_catalogo_web_id ON public.mv_catalogo_web (id_producto);");
        DB::statement("CREATE INDEX idx_mv_catalogo_web_inventario ON public.mv_catalogo_web (inventario);");
        DB::statement("CREATE INDEX idx_mv_catalogo_web_categoria ON public.mv_catalogo_web (categoria);");
        DB::statement("CREATE INDEX idx_mv_catalogo_nombre_trgm ON public.mv_catalogo_web USING gin (nombre_p public.gin_trgm_ops);");
        DB::statement("CREATE INDEX idx_mv_catalogo_desc_trgm ON public.mv_catalogo_web USING gin (descripcion public.gin_trgm_ops);");

        DB::statement("REFRESH MATERIALIZED VIEW public.mv_catalogo_web;");
    }
};
