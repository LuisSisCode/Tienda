<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Migración de índices de rendimiento para el módulo de Productos.
 *
 * Contexto PostgreSQL:
 *   - idx_productos_nombre_trgm: acelera la búsqueda ILIKE "%term%"
 *     sobre nombre_p. Requiere extensión pg_trgm.
 *   - idx_productos_descripcion_trgm: acelera la búsqueda ILIKE sobre descripcion.
 *   - idx_productos_categoria_activo: cubre el filtro compuesto más frecuente.
 *   - idx_productos_tipo_manejo: cubre el filtro WHERE tipo_manejo = ?
 *   - idx_productos_permite_alquiler: cubre el filtro booleano.
 *   - idx_productos_activo: cubre el filtro WHERE activo = ?
 *
 * Todos los índices son CONCURRENTLY para cero downtime en producción.
 * withinTransaction = false requerido por PostgreSQL para CONCURRENTLY.
 */
return new class extends Migration
{
    public $withinTransaction = false;

    public function up(): void
    {
        // Habilitar extensión pg_trgm si no está activa (idempotente)
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        // ── GIN + trgm para búsqueda ILIKE "%term%" en nombre ─────────────────
        // Sin este índice, ILIKE hace full-scan. Con GIN+trgm es O(log n).
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_nombre_trgm
             ON productos USING GIN (nombre_p gin_trgm_ops)'
        );

        // ── GIN + trgm para búsqueda ILIKE "%term%" en descripción ───────────
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_descripcion_trgm
             ON productos USING GIN (descripcion gin_trgm_ops)'
        );

        // ── B-Tree compuesto: categoría + activo ──────────────────────────────
        // Cubre la query más frecuente del catálogo:
        // WHERE id_categoria = ? AND activo = TRUE ORDER BY creado_en DESC
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_categoria_activo
             ON productos (id_categoria, activo)'
        );

        // ── B-Tree: tipo de manejo ────────────────────────────────────────────
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_tipo_manejo
             ON productos (tipo_manejo)'
        );

        // ── B-Tree parcial: permite_alquiler=true ────────────────────────────
        // Solo indexa los productos alquilables (subconjunto pequeño)
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_permite_alquiler
             ON productos (permite_alquiler)
             WHERE permite_alquiler = TRUE'
        );

        // ── B-Tree: creado_en DESC (sort por defecto del listado) ─────────────
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_creado_en
             ON productos (creado_en DESC)'
        );

        // ── B-Tree parcial: activo=true (filtro más frecuente del frontend) ───
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_productos_activo
             ON productos (activo)
             WHERE activo = TRUE'
        );
    }

    public function down(): void
    {
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_nombre_trgm');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_descripcion_trgm');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_categoria_activo');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_tipo_manejo');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_permite_alquiler');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_creado_en');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_productos_activo');
    }
};
