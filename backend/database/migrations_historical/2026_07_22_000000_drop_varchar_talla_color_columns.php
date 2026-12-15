<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations (FASE 4 - Retiro definitivo de columnas de texto libre e inclusión de restricciones FK).
     */
    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            // 1. Eliminar índices trigram obsoletos que apuntaban a las columnas de texto libre
            DB::statement("DROP INDEX IF EXISTS idx_variantes_talla_trgm;");
            DB::statement("DROP INDEX IF EXISTS idx_variantes_color_trgm;");

            // 2. Agregar restricción UNIQUE (id_producto, id_talla, id_color) en variantes_producto
            // evita la creación de combinaciones de variantes duplicadas para un mismo producto
            DB::statement("
                CREATE UNIQUE INDEX idx_variantes_producto_talla_color_unique
                ON variantes_producto (id_producto, id_talla, id_color)
                WHERE id_talla IS NOT NULL AND id_color IS NOT NULL;
            ");
        }

        // 3. Eliminar columnas viejas de texto libre
        Schema::table('variantes_producto', function (Blueprint $table) {
            $table->dropColumn(['talla', 'color']);
        });

        Schema::table('piezas_unicas', function (Blueprint $table) {
            $table->dropColumn(['talla', 'color']);
        });
    }

    /**
     * Reverse the migrations (Rollback: restaura columnas de texto y re-pobla desde relaciones FK).
     */
    public function down(): void
    {
        Schema::table('variantes_producto', function (Blueprint $table) {
            $table->string('talla', 10)->nullable();
            $table->string('color', 30)->nullable();
        });

        Schema::table('piezas_unicas', function (Blueprint $table) {
            $table->string('talla', 10)->nullable();
            $table->string('color', 30)->nullable();
        });

        if (config('database.default') === 'pgsql') {
            // Re-poblar columnas varchar desde las relaciones FK
            DB::statement("
                UPDATE variantes_producto vp
                SET talla = t.valor
                FROM tallas t
                WHERE vp.id_talla = t.id_talla;
            ");

            DB::statement("
                UPDATE variantes_producto vp
                SET color = c.nombre
                FROM colores c
                WHERE vp.id_color = c.id_color;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET talla = t.valor
                FROM tallas t
                WHERE pu.id_talla = t.id_talla;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET color = c.nombre
                FROM colores c
                WHERE pu.id_color = c.id_color;
            ");

            // Restaurar índices trigram
            DB::statement("CREATE INDEX IF NOT EXISTS idx_variantes_talla_trgm ON variantes_producto USING GIN (talla gin_trgm_ops);");
            DB::statement("CREATE INDEX IF NOT EXISTS idx_variantes_color_trgm ON variantes_producto USING GIN (color gin_trgm_ops);");

            // Eliminar índice único compuesto
            DB::statement("DROP INDEX IF EXISTS idx_variantes_producto_talla_color_unique;");
        }
    }
};
