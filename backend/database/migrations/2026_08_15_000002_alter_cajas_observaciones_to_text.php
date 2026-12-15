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
        if (config('database.default') === 'pgsql') {
            DB::statement('ALTER TABLE public.cajas ALTER COLUMN observaciones TYPE text;');
        } else {
            Schema::table('cajas', function (Blueprint $table) {
                $table->text('observaciones')->nullable()->change();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement('ALTER TABLE public.cajas ALTER COLUMN observaciones TYPE varchar(300);');
        } else {
            Schema::table('cajas', function (Blueprint $table) {
                $table->string('observaciones', 300)->nullable()->change();
            });
        }
    }
};
