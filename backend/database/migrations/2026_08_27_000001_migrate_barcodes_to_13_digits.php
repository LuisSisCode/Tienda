<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Estandariza todos los códigos de barra a 13 caracteres: 1 letra (P) + 12 dígitos con ceros de relleno.
     */
    public function up(): void
    {
        // 1. Actualizar códigos de barras en productos maestros (P + 12 dígitos)
        DB::statement("
            UPDATE productos 
            SET codigo_barras = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barras FROM 2), '0'), 12, '0') 
            WHERE codigo_barras ~* '^[GP][0-9]+$'
        ");

        // 2. Actualizar códigos de barras en variantes de productos (P + 12 dígitos)
        DB::statement("
            UPDATE variantes_producto 
            SET codigo_barra = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barra FROM 2), '0'), 12, '0') 
            WHERE codigo_barra ~* '^[GP][0-9]+$'
        ");

        // 3. Actualizar códigos de barras en piezas únicas (P + 12 dígitos)
        DB::statement("
            UPDATE piezas_unicas 
            SET codigo_barra = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barra FROM 2), '0'), 12, '0') 
            WHERE codigo_barra ~* '^[GP][0-9]+$'
        ");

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
        // Revertir a formato de 9 dígitos si fuera necesario (P + 9 dígitos)
        DB::statement("
            UPDATE productos 
            SET codigo_barras = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barras FROM 2), '0'), 9, '0') 
            WHERE codigo_barras ~* '^[GP][0-9]+$'
        ");
        DB::statement("
            UPDATE variantes_producto 
            SET codigo_barra = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barra FROM 2), '0'), 9, '0') 
            WHERE codigo_barra ~* '^[GP][0-9]+$'
        ");
        DB::statement("
            UPDATE piezas_unicas 
            SET codigo_barra = 'P' || LPAD(LTRIM(SUBSTRING(codigo_barra FROM 2), '0'), 9, '0') 
            WHERE codigo_barra ~* '^[GP][0-9]+$'
        ");

        try {
            DB::statement("REFRESH MATERIALIZED VIEW CONCURRENTLY mv_catalogo_web");
        } catch (\Throwable $e) {
            // Silencioso
        }
    }
};
