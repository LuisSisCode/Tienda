<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('marca_p', function (Blueprint $table) {
            $table->dropUnique('marca_p_codigo_unique');
            $table->dropColumn('codigo');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('marca_p', function (Blueprint $table) {
            $table->string('codigo', 20)->nullable()->unique('marca_p_codigo_unique');
        });
    }
};
