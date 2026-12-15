<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * MEDIO-1 (Auditoría Caja): Amplía la precisión de columnas monetarias.
 *
 * Problema original:
 *  - cajas.monto_apertura = decimal(6,2)  → máximo Bs 9,999.99
 *  - cajas.monto_cierre   = decimal(7,2)  → máximo Bs 99,999.99
 *  - ventas.total / subtotal              → decimal(7,2) igual
 *
 * Fix: decimal(10,2) → soporta hasta Bs 99,999,999.99 en cualquier columna.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Ampliar cajas
        Schema::table('cajas', function (Blueprint $table) {
            $table->decimal('monto_apertura', 10, 2)->default(0)->change();
            $table->decimal('monto_cierre', 10, 2)->nullable()->change();
        });

        // Ampliar ventas
        Schema::table('ventas', function (Blueprint $table) {
            $table->decimal('subtotal', 10, 2)->change();
            $table->decimal('total', 10, 2)->change();
            $table->decimal('monto_recibido', 10, 2)->nullable()->change();
            $table->decimal('cambio', 10, 2)->nullable()->change();
        });

        // Ampliar detalle_venta
        Schema::table('detalle_venta', function (Blueprint $table) {
            $table->decimal('precio_unitario', 10, 2)->change();
            $table->decimal('subtotal', 10, 2)->change();
            $table->decimal('costo_unitario', 10, 2)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('cajas', function (Blueprint $table) {
            $table->decimal('monto_apertura', 6, 2)->default(0)->change();
            $table->decimal('monto_cierre', 7, 2)->nullable()->change();
        });

        Schema::table('ventas', function (Blueprint $table) {
            $table->decimal('subtotal', 7, 2)->change();
            $table->decimal('total', 7, 2)->change();
            $table->decimal('monto_recibido', 7, 2)->nullable()->change();
            $table->decimal('cambio', 7, 2)->nullable()->change();
        });

        Schema::table('detalle_venta', function (Blueprint $table) {
            $table->decimal('precio_unitario', 7, 2)->change();
            $table->decimal('subtotal', 7, 2)->change();
            $table->decimal('costo_unitario', 7, 2)->nullable()->change();
        });
    }
};
