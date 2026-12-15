<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Migración de índices de rendimiento para el módulo de Variantes.
 *
 * Contexto PostgreSQL:
 *   - Los índices GIN con pg_trgm habilitan búsquedas ILIKE eficientes
 *     sin full-scan (usados en el filtro 'buscar' del index()).
 *   - El índice compuesto (id_producto, activo) cubre los filtros más
 *     frecuentes del listado de variantes.
 *   - El índice en detalle_venta(id_variante) acelera el withCount()
 *     usado en destroy() para verificar si la variante tiene ventas.
 *
 * Todos los índices son CONCURRENTLY para evitar bloqueos en producción.
 * NOTA: CREATE INDEX CONCURRENTLY no puede ejecutarse dentro de una
 * transacción, por eso se usa $this->connection = null y statement() directo.
 */
return new class extends Migration
{
    /**
     * Deshabilitar transacciones automáticas de la migración.
     * Requerido para CREATE INDEX CONCURRENTLY en PostgreSQL.
     */
    public $withinTransaction = false;

    public function up(): void
    {
        // ── Activar extensión pg_trgm (si no está activa) ──────────────────────
        // Requerida para índices GIN que aceleran búsquedas ILIKE "%term%"
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        // ── Índice compuesto: filtros principales del index() ──────────────────
        // Cubre la consulta más frecuente: listar variantes de un producto activo
        // WHERE id_producto = ? AND activo = ?
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_variantes_producto_activo
             ON variantes_producto (id_producto, activo)'
        );

        // ── Índice en codigo_barra ─────────────────────────────────────────────
        // Acelera el Rule::unique de StoreVarianteRequest y la búsqueda ILIKE
        // También cubre: WHERE codigo_barra = ? (unique check en store/update)
        DB::statement(
            'CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_variantes_codigo_barra_unique
             ON variantes_producto (codigo_barra)'
        );

        // ── Índices GIN para búsqueda ILIKE en talla y color ──────────────────
        // Sin estos, cada búsqueda en el filtro 'buscar' hace full-scan.
        // Con GIN+trgm: O(log n) en lugar de O(n).
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_variantes_talla_trgm
             ON variantes_producto USING GIN (talla gin_trgm_ops)'
        );

        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_variantes_color_trgm
             ON variantes_producto USING GIN (color gin_trgm_ops)'
        );

        // ── Índice en detalle_venta(id_variante) ──────────────────────────────
        // Acelera el withCount('detallesVenta') en destroy() y el
        // loadCount('detallesVenta') en VarianteService::eliminarVariante().
        // Sin este índice, el COUNT(*) hace full-scan de detalle_venta.
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_detalle_venta_id_variante
             ON detalle_venta (id_variante)
             WHERE id_variante IS NOT NULL'
        );

        // ── Índice en variantes_producto(activo) ──────────────────────────────
        // Cubre el filtro standalone WHERE activo = true/false
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_variantes_activo
             ON variantes_producto (activo)
             WHERE activo = true'
        );
    }

    public function down(): void
    {
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_variantes_producto_activo');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_variantes_codigo_barra_unique');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_variantes_talla_trgm');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_variantes_color_trgm');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_detalle_venta_id_variante');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_variantes_activo');
    }
};
