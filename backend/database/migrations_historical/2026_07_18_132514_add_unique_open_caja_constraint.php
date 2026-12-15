<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE UNIQUE INDEX cajas_solo_una_abierta ON cajas ((estado)) WHERE estado = 'abierta'");
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS cajas_solo_una_abierta');
    }
};