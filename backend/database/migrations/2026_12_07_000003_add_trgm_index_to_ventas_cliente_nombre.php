<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * CREATE INDEX CONCURRENTLY / DROP INDEX CONCURRENTLY en PostgreSQL
     * no pueden ejecutarse dentro de una transacción.
     */
    public $withinTransaction = false;

    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
            DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_cliente_nombre_trgm ON ventas USING gin (cliente_nombre gin_trgm_ops)');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_cliente_nombre_trgm');
        }
    }
};
