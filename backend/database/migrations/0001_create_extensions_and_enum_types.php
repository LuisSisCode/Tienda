<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            // Habilitar extensión pg_trgm para búsquedas difusas
            DB::statement("CREATE EXTENSION IF NOT EXISTS pg_trgm;");

            // Crear tipos ENUM nativos si no existen
            $enums = [
                "clasificacion_gasto AS ENUM ('corriente', 'no_corriente', 'retiro_personal')",
                "estado_alquiler AS ENUM ('activo', 'devuelto', 'atrasado', 'cancelado')",
                "estado_caja AS ENUM ('abierta', 'cerrada')",
                "estado_pieza AS ENUM ('disponible', 'reservada', 'vendida', 'alquilada', 'en_mantenimiento', 'baja')",
                "estado_usuario AS ENUM ('activo', 'inactivo')",
                "estado_venta AS ENUM ('completada', 'anulada', 'devuelta')",
                "tipo_foto AS ENUM ('frente', 'atras', 'costado', 'detalle', 'otra')",
                "tipo_garantia AS ENUM ('efectivo', 'prenda_identidad', 'otro')",
                "tipo_manejo_producto AS ENUM ('stock', 'pieza_unica')",
                "tipo_movimiento_fin AS ENUM ('ingreso', 'egreso')",
            ];

            foreach ($enums as $enumDef) {
                DB::statement("DO $$ BEGIN CREATE TYPE public.{$enumDef}; EXCEPTION WHEN duplicate_object THEN NULL; END $$;");
            }

            // Secuencia global para número de boleta
            DB::statement("CREATE SEQUENCE IF NOT EXISTS public.seq_numero_boleta START WITH 1 INCREMENT BY 1;");
        }
    }

    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("DROP SEQUENCE IF EXISTS public.seq_numero_boleta;");
            DB::statement("DROP TYPE IF EXISTS public.clasificacion_gasto;");
            DB::statement("DROP TYPE IF EXISTS public.estado_alquiler;");
            DB::statement("DROP TYPE IF EXISTS public.estado_caja;");
            DB::statement("DROP TYPE IF EXISTS public.estado_pieza;");
            DB::statement("DROP TYPE IF EXISTS public.estado_usuario;");
            DB::statement("DROP TYPE IF EXISTS public.estado_venta;");
            DB::statement("DROP TYPE IF EXISTS public.tipo_foto;");
            DB::statement("DROP TYPE IF EXISTS public.tipo_garantia;");
            DB::statement("DROP TYPE IF EXISTS public.tipo_manejo_producto;");
            DB::statement("DROP TYPE IF EXISTS public.tipo_movimiento_fin;");
        }
    }
};
