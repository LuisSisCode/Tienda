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
        // 1. Tabla de slides de imágenes del Hero Principal
        Schema::create('hero_slides', function (Blueprint $table) {
            $table->id('id_hero_slide');
            $table->string('titulo', 150)->nullable();
            $table->string('subtitulo', 255)->nullable();
            $table->string('imagen', 500);
            $table->string('posicion', 20)->default('izquierda'); // 'izquierda' o 'derecha'
            $table->integer('orden')->default(1);
            $table->boolean('activo')->default(true);
            $table->timestamps();
        });

        // 2. Tabla de Colecciones Dinámicas configurables por la tienda
        Schema::create('colecciones', function (Blueprint $table) {
            $table->id('id_coleccion');
            $table->string('titulo', 150);
            $table->string('subtitulo', 255)->nullable();
            $table->string('texto_script', 100)->nullable()->default('Gianna Fashion');
            $table->string('imagen', 500)->nullable();
            $table->string('categoria_slug', 100)->nullable();
            $table->string('enlace_url', 255)->nullable();
            $table->boolean('mostrar_carrusel')->default(true);
            $table->integer('orden')->default(1);
            $table->boolean('activo')->default(true);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('colecciones');
        Schema::dropIfExists('hero_slides');
    }
};
