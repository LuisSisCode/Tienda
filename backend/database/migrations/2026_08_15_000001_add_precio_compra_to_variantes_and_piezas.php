<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('variantes_producto', 'precio_compra')) {
            Schema::table('variantes_producto', function (Blueprint $table) {
                $table->decimal('precio_compra', 7, 2)->nullable();
            });
        }

        if (!Schema::hasColumn('piezas_unicas', 'precio_compra')) {
            Schema::table('piezas_unicas', function (Blueprint $table) {
                $table->decimal('precio_compra', 7, 2)->nullable();
            });
        }

        // 1. Poblado inicial con el precio_compra base del producto si existe
        DB::statement("
            UPDATE variantes_producto v
            SET precio_compra = p.precio_compra
            FROM productos p
            WHERE v.id_producto = p.id_producto
              AND p.precio_compra IS NOT NULL
              AND v.precio_compra IS NULL
        ");

        DB::statement("
            UPDATE piezas_unicas pu
            SET precio_compra = p.precio_compra
            FROM productos p
            WHERE pu.id_producto = p.id_producto
              AND p.precio_compra IS NOT NULL
              AND pu.precio_compra IS NULL
        ");

        // 2. Si existen compras registradas en detalle_compras, asignar el precio_compra_unitario específico
        try {
            DB::statement("
                UPDATE variantes_producto v
                SET precio_compra = dc.precio_compra_unitario
                FROM (
                    SELECT DISTINCT ON (id_variante) id_variante, precio_compra_unitario
                    FROM detalle_compras
                    WHERE id_variante IS NOT NULL
                    ORDER BY id_variante, id_detalle_compra DESC
                ) dc
                WHERE v.id_variante = dc.id_variante
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET precio_compra = dc.precio_compra_unitario
                FROM detalle_compras dc
                WHERE pu.id_pieza = dc.id_pieza AND dc.precio_compra_unitario IS NOT NULL
            ");
        } catch (\Throwable $e) {
            // detalle_compras puede estar vacía o no contener id_variante aún
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('variantes_producto', 'precio_compra')) {
            Schema::table('variantes_producto', function (Blueprint $table) {
                $table->dropColumn('precio_compra');
            });
        }

        if (Schema::hasColumn('piezas_unicas', 'precio_compra')) {
            Schema::table('piezas_unicas', function (Blueprint $table) {
                $table->dropColumn('precio_compra');
            });
        }
    }
};
