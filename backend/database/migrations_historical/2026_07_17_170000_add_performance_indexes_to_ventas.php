<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Migración de índices de rendimiento para el módulo de Ventas.
 *
 * Contexto PostgreSQL:
 *   - idx_ventas_fecha_hora: cubre el ORDER BY y los filtros de rango de fechas.
 *     Los filtros usan comparación directa de timestamptz (no DATE()), por lo que
 *     el índice B-Tree es eficiente.
 *   - idx_ventas_fecha_estado: cubre la consulta más frecuente del index():
 *     listar ventas completadas/anuladas en un rango de fechas.
 *   - idx_detalle_venta_id_venta: acelera la carga eager de detalles (with('detalles')).
 *
 * Todos los índices son CONCURRENTLY para cero downtime en producción.
 */
return new class extends Migration
{
    /**
     * Deshabilitar transacciones automáticas.
     * Requerido para CREATE INDEX CONCURRENTLY en PostgreSQL.
     */
    public $withinTransaction = false;

    public function up(): void
    {
        // ── ventas(fecha_hora DESC) ────────────────────────────────────────────
        // Cubre el ORDER BY fecha_hora DESC (sort por defecto del listado)
        // y los filtros de rango WHERE fecha_hora >= ? AND fecha_hora <= ?
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_fecha_hora
             ON ventas (fecha_hora DESC)'
        );

        // ── ventas(estado, fecha_hora DESC) ───────────────────────────────────
        // Cubre el filtro compuesto más frecuente:
        // WHERE estado = ? ORDER BY fecha_hora DESC
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_estado_fecha
             ON ventas (estado, fecha_hora DESC)'
        );

        // ── ventas(id_usuario) ────────────────────────────────────────────────
        // Cubre el filtro WHERE id_usuario = ?
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_id_usuario
             ON ventas (id_usuario)'
        );

        // ── ventas(id_metodo_pago) ────────────────────────────────────────────
        // Cubre el filtro WHERE id_metodo_pago = ?
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_id_metodo_pago
             ON ventas (id_metodo_pago)'
        );

        // ── ventas(numero_boleta) ─────────────────────────────────────────────
        // Cubre el filtro de búsqueda por número de boleta WHERE numero_boleta = ?
        // También cubre el ORDER BY numero_boleta
        DB::statement(
            'CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_numero_boleta
             ON ventas (numero_boleta)
             WHERE numero_boleta IS NOT NULL'
        );

        // ── detalle_venta(id_venta) ───────────────────────────────────────────
        // Acelera la carga eager: with('detalles') / loadMissing('detalles')
        // que genera: SELECT * FROM detalle_venta WHERE id_venta IN (...)
        // Sin este índice, cada carga de detalles hace full-scan.
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_detalle_venta_id_venta
             ON detalle_venta (id_venta)'
        );

        // ── detalle_venta(id_pieza) ───────────────────────────────────────────
        // Acelera carga de detalles de piezas únicas
        DB::statement(
            'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_detalle_venta_id_pieza
             ON detalle_venta (id_pieza)
             WHERE id_pieza IS NOT NULL'
        );
    }

    public function down(): void
    {
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_fecha_hora');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_estado_fecha');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_id_usuario');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_id_metodo_pago');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_numero_boleta');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_detalle_venta_id_venta');
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_detalle_venta_id_pieza');
    }
};
