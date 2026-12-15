<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

/**
 * Corrección: agrega id_caja a movimiento_financiero para que
 * FinanzasService filtre movimientos por caja y no por rango de fechas.
 *
 * El campo es NULLABLE para mantener compatibilidad con datos históricos.
 * Los registros existentes se retroalimentan buscando la caja cuyo rango
 * (fecha_apertura..fecha_cierre/now) contiene la fecha del movimiento.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('movimiento_financiero', 'id_caja')) {
            Schema::table('movimiento_financiero', function (Blueprint $table) {
                $table->integer('id_caja')->nullable()->after('id_alquiler');
                $table->foreign('id_caja')
                      ->references('id_caja')
                      ->on('cajas')
                      ->onDelete('restrict');
                $table->index('id_caja', 'idx_movimiento_financiero_id_caja');
            });
        }

        // Retroalimentar registros históricos: asignar la caja cuyo turno
        // contiene la fecha del movimiento.
        if (config('database.default') === 'pgsql') {
            DB::statement("
                UPDATE movimiento_financiero mf
                SET id_caja = c.id_caja
                FROM cajas c
                WHERE mf.id_caja IS NULL
                  AND mf.fecha >= c.fecha_apertura
                  AND mf.fecha <= COALESCE(c.fecha_cierre, now())
            ");
        } else {
            DB::statement("
                UPDATE movimiento_financiero mf
                INNER JOIN cajas c
                    ON mf.fecha >= c.fecha_apertura
                   AND mf.fecha <= COALESCE(c.fecha_cierre, NOW())
                SET mf.id_caja = c.id_caja
                WHERE mf.id_caja IS NULL
            ");
        }
    }

    public function down(): void
    {
        Schema::table('movimiento_financiero', function (Blueprint $table) {
            $table->dropForeign(['id_caja']);
            $table->dropIndex('idx_movimiento_financiero_id_caja');
            $table->dropColumn('id_caja');
        });
    }
};
