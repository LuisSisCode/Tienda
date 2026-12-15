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
        Schema::create('fotos_producto', function (Blueprint $table) {
            $table->increments('id_foto');
            $table->integer('id_producto')->nullable();
            $table->integer('id_variante')->nullable();
            $table->integer('id_pieza')->nullable();
            $table->string('url', 300);
            $table->string('tipo_foto')->default('otra'); // DB type: tipo_foto
            $table->boolean('es_principal')->default(false);
            $table->smallInteger('orden')->default(0);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
            $table->foreign('id_variante')->references('id_variante')->on('variantes_producto')->onDelete('restrict');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('fotos_producto');
    }
};