<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ALTO-2 (Auditoría Caja): Agrega columna `subtipo` a movimiento_financiero.
 *
 * Propósito: evitar que la lógica de negocio dependa de nombres de categoría
 * para distinguir tipos de movimiento (garantías vs ingresos operativos vs
 * retiros). Con este campo se puede filtrar de forma estructurada y los
 * reportes no se rompen si se renombra una categoría.
 *
 * Valores usados por CajaService:
 *  - garantia_recibida   → depósito de garantía recibido de cliente
 *  - garantia_devuelta   → devolución de garantía al cliente
 *  - ingreso_manual      → ingreso de efectivo registrado manualmente
 *  - retiro_manual       → retiro operativo de efectivo (pago proveedor, etc.)
 *  - anulacion_venta     → egreso por anulación/devolución de venta
 *  - pago_banco          → cobro procesado por banco/QR (no entra a gaveta)
 *  - null                → movimiento generado por sistema sin sub-tipo
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('movimiento_financiero', function (Blueprint $table) {
            $table->string('subtipo', 40)
                ->nullable()
                ->after('descripcion')
                ->comment('garantia_recibida|garantia_devuelta|ingreso_manual|retiro_manual|anulacion_venta|pago_banco');
        });

        // Índice para filtrar rápido por sub-tipo en reportes de turno
        if (config('database.default') === 'pgsql') {
            \Illuminate\Support\Facades\DB::statement(
                'CREATE INDEX idx_movfin_subtipo ON movimiento_financiero (subtipo) WHERE subtipo IS NOT NULL'
            );
        }
    }

    public function down(): void
    {
        Schema::table('movimiento_financiero', function (Blueprint $table) {
            $table->dropColumn('subtipo');
        });
    }
};

