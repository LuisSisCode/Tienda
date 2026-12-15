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
        // 1. Actualizar códigos de barras en productos maestros (de G a P)
        DB::statement("UPDATE productos SET codigo_barras = 'P' || SUBSTRING(codigo_barras FROM 2) WHERE codigo_barras LIKE 'G%' OR codigo_barras LIKE 'g%'");

        // 2. Actualizar códigos de barras en variantes de productos
        DB::statement("UPDATE variantes_producto SET codigo_barra = 'P' || SUBSTRING(codigo_barra FROM 2) WHERE codigo_barra LIKE 'G%' OR codigo_barra LIKE 'g%'");

        // 3. Actualizar códigos de barras en piezas únicas
        DB::statement("UPDATE piezas_unicas SET codigo_barra = 'P' || SUBSTRING(codigo_barra FROM 2) WHERE codigo_barra LIKE 'G%' OR codigo_barra LIKE 'g%'");

        // 4. Refrescar la vista materializada del catálogo si existe
        try {
            DB::statement("REFRESH MATERIALIZED VIEW CONCURRENTLY mv_catalogo_web");
        } catch (\Throwable $e) {
            try {
                DB::statement("REFRESH MATERIALIZED VIEW mv_catalogo_web");
            } catch (\Throwable $e2) {
                // Silencioso si la vista no está disponible en este entorno
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Revertir de P a G si fuera necesario
        DB::statement("UPDATE productos SET codigo_barras = 'G' || SUBSTRING(codigo_barras FROM 2) WHERE codigo_barras LIKE 'P%' OR codigo_barras LIKE 'p%'");
        DB::statement("UPDATE variantes_producto SET codigo_barra = 'G' || SUBSTRING(codigo_barra FROM 2) WHERE codigo_barra LIKE 'P%' OR codigo_barra LIKE 'p%'");
        DB::statement("UPDATE piezas_unicas SET codigo_barra = 'G' || SUBSTRING(codigo_barra FROM 2) WHERE codigo_barra LIKE 'P%' OR codigo_barra LIKE 'p%'");

        try {
            DB::statement("REFRESH MATERIALIZED VIEW CONCURRENTLY mv_catalogo_web");
        } catch (\Throwable $e) {
            // Silencioso
        }
    }
};
