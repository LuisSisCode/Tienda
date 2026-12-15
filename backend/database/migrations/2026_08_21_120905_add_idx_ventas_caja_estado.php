<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement('CREATE INDEX IF NOT EXISTS idx_ventas_caja_estado ON ventas (id_caja, estado)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_cajas_usuario_fecha ON cajas (id_usuario_apertura, fecha_apertura DESC)');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS idx_ventas_caja_estado');
        DB::statement('DROP INDEX IF EXISTS idx_cajas_usuario_fecha');
    }
};
