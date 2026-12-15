<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('movimiento_financiero', function (Blueprint $table) {
            if (!Schema::hasColumn('movimiento_financiero', 'id_compra')) {
                $table->integer('id_compra')->nullable()->after('id_alquiler');
                $table->foreign('id_compra')
                    ->references('id_compra')
                    ->on('compras')
                    ->onDelete('set null');
                $table->index('id_compra', 'idx_movimiento_financiero_id_compra');
            }

            if (!Schema::hasColumn('movimiento_financiero', 'anulado')) {
                $table->boolean('anulado')->default(false)->after('subtipo');
                $table->index('anulado', 'idx_movimiento_financiero_anulado');
            }
        });

        // Backfill de id_compra para movimientos históricos existentes
        if (config('database.default') === 'pgsql') {
            DB::statement("
                UPDATE movimiento_financiero
                SET id_compra = CAST(SUBSTRING(descripcion FROM 'Compra #([0-9]+)') AS INTEGER)
                WHERE descripcion LIKE 'Compra #%'
                  AND id_compra IS NULL
                  AND SUBSTRING(descripcion FROM 'Compra #([0-9]+)') IS NOT NULL;
            ");

            // Actualizar vista SQL vw_libro_caja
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
                    mf.id_alquiler,
                    mf.id_compra,
                    mf.anulado
                   FROM public.movimiento_financiero mf
                     JOIN public.categoria_financiero cf ON cf.id_movimiento = mf.id_movimiento
                     LEFT JOIN public.usuarios u ON u.id_usuario = mf.id_usuario
                  WHERE COALESCE(mf.anulado, false) = false;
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

        Schema::table('movimiento_financiero', function (Blueprint $table) {
            if (Schema::hasColumn('movimiento_financiero', 'anulado')) {
                $table->dropIndex('idx_movimiento_financiero_anulado');
                $table->dropColumn('anulado');
            }
            if (Schema::hasColumn('movimiento_financiero', 'id_compra')) {
                $table->dropForeign(['id_compra']);
                $table->dropIndex('idx_movimiento_financiero_id_compra');
                $table->dropColumn('id_compra');
            }
        });
    }
};
