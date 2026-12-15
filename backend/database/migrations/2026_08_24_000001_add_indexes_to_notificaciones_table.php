<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('notificaciones')) {
            // 1. Índice único parcial para evitar duplicados bajo concurrencia
            DB::statement("
                CREATE UNIQUE INDEX IF NOT EXISTS notificaciones_entity_key_activa_unq
                ON notificaciones ((meta->>'entity_key'), tipo)
                WHERE descartada = false AND (meta->>'entity_key') IS NOT NULL
            ");

            // 2. Índice de expresión para búsquedas y resoluciones rápidas por entity_key
            DB::statement("
                CREATE INDEX IF NOT EXISTS notificaciones_entity_key_idx
                ON notificaciones ((meta->>'entity_key'))
                WHERE descartada = false
            ");

            // 3. Índice compuesto para listado paginado por fecha
            DB::statement("
                CREATE INDEX IF NOT EXISTS notificaciones_descartada_created_at_idx
                ON notificaciones (descartada, created_at DESC)
            ");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('notificaciones')) {
            DB::statement("DROP INDEX IF EXISTS notificaciones_entity_key_activa_unq");
            DB::statement("DROP INDEX IF EXISTS notificaciones_entity_key_idx");
            DB::statement("DROP INDEX IF EXISTS notificaciones_descartada_created_at_idx");
        }
    }
};
