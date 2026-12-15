<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasColumn('categoria_financiero', 'descripcion')) {
            Schema::table('categoria_financiero', function (Blueprint $table) {
                $table->string('descripcion', 255)->nullable()->after('nombre');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('categoria_financiero', function (Blueprint $table) {
            $table->dropColumn('descripcion');
        });
    }
};
