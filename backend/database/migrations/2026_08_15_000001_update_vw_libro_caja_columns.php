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
        if (config('database.default') === 'pgsql') {
            DB::statement("DROP VIEW IF EXISTS public.vw_libro_caja CASCADE;");
            DB::statement("
                CREATE VIEW public.vw_libro_caja AS
                 SELECT mf.id_financiero,
                    mf.fecha,
                    cf.nombre AS categoria,
                    cf.tipo,
                    cf.clasificacion,
                    mf.descripcion,
                    mf.monto,
                    mf.numero_comprobante,
                    mf.id_caja,
                    TRIM(CONCAT(u.nombre, ' ', COALESCE(u.apellidos, ''))) AS usuario,
                    mf.id_venta,
                    mf.id_alquiler
                   FROM public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON cf.id_movimiento = mf.id_movimiento
                     LEFT JOIN public.usuarios u ON u.id_usuario = mf.id_usuario;
            ");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("DROP VIEW IF EXISTS public.vw_libro_caja CASCADE;");
            DB::statement("
                CREATE VIEW public.vw_libro_caja AS
                 SELECT mf.id_financiero,
                    mf.fecha,
                    cf.nombre AS categoria,
                    cf.tipo,
                    cf.clasificacion,
                    mf.descripcion,
                    mf.monto,
                    mf.id_venta,
                    mf.id_alquiler
                   FROM public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON cf.id_movimiento = mf.id_movimiento;
            ");
        }
    }
};
