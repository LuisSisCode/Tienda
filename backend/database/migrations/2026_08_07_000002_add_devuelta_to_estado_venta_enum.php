<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public $withinTransaction = false;

    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("ALTER TYPE public.estado_venta ADD VALUE IF NOT EXISTS 'devuelta';");
        }
    }

    public function down(): void
    {
        // Enums in Postgres cannot easily have values removed.
    }
};
