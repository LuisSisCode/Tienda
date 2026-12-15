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
            // Actualizar costo_unitario desde variantes_producto -> productos
            DB::statement("
                UPDATE detalle_venta dv
                SET costo_unitario = p.precio_compra
                FROM variantes_producto vp
                JOIN productos p ON p.id_producto = vp.id_producto
                WHERE dv.id_variante = vp.id_variante
                  AND (dv.costo_unitario IS NULL OR dv.costo_unitario = 0.00)
                  AND p.precio_compra > 0;
            ");

            // Actualizar costo_unitario desde piezas_unicas -> productos
            DB::statement("
                UPDATE detalle_venta dv
                SET costo_unitario = p.precio_compra
                FROM piezas_unicas pu
                JOIN productos p ON p.id_producto = pu.id_producto
                WHERE dv.id_pieza = pu.id_pieza
                  AND (dv.costo_unitario IS NULL OR dv.costo_unitario = 0.00)
                  AND p.precio_compra > 0;
            ");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No revierte el backfill para mantener la integridad de los datos financieros.
    }
};
