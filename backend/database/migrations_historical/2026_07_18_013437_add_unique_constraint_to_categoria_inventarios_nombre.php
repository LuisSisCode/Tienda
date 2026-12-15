<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categoria_inventarios', function (Blueprint $table) {
            $table->unique(['id_inventario', 'nombre'], 'categoria_inventarios_inventario_nombre_unique');
        });
    }

    public function down(): void
    {
        Schema::table('categoria_inventarios', function (Blueprint $table) {
            $table->dropUnique('categoria_inventarios_inventario_nombre_unique');
        });
    }
};