<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

/**
 * Corrección: agrega id_caja a alquileres para que CajaService
 * filtre alquileres por caja y no por rango de fechas.
 *
 * El campo es NULLABLE para mantener compatibilidad con datos históricos.
 * Los registros existentes se retroalimentan buscando la caja cuyo turno
 * (fecha_apertura..fecha_cierre/now) contiene la fecha del alquiler.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('alquileres', 'id_caja')) {
            Schema::table('alquileres', function (Blueprint $table) {
                $table->integer('id_caja')->nullable()->after('id_metodo_p');
                $table->foreign('id_caja')
                      ->references('id_caja')
                      ->on('cajas')
                      ->onDelete('restrict');
                $table->index('id_caja', 'idx_alquileres_id_caja');
            });
        }

        // Retroalimentar registros históricos.
        if (config('database.default') === 'pgsql') {
            DB::statement("
                UPDATE alquileres a
                SET id_caja = c.id_caja
                FROM cajas c
                WHERE a.id_caja IS NULL
                  AND a.fecha_alquiler >= c.fecha_apertura
                  AND a.fecha_alquiler <= COALESCE(c.fecha_cierre, now())
            ");
        } else {
            DB::statement("
                UPDATE alquileres a
                INNER JOIN cajas c
                    ON a.fecha_alquiler >= c.fecha_apertura
                   AND a.fecha_alquiler <= COALESCE(c.fecha_cierre, NOW())
                SET a.id_caja = c.id_caja
                WHERE a.id_caja IS NULL
            ");
        }
    }

    public function down(): void
    {
        Schema::table('alquileres', function (Blueprint $table) {
            $table->dropForeign(['id_caja']);
            $table->dropIndex('idx_alquileres_id_caja');
            $table->dropColumn('id_caja');
        });
    }
};
