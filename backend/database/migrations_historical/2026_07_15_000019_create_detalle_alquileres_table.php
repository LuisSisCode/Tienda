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
        Schema::create('detalle_alquileres', function (Blueprint $table) {
            $table->increments('id_detalle_a');
            $table->integer('id_alquiler');
            $table->integer('id_pieza');
            $table->decimal('precio_alquiler', 6, 2);
            $table->string('condicion_entrega', 200)->nullable();
            $table->string('condicion_devolucion', 200)->nullable();
            $table->foreign('id_alquiler')->references('id_alquiler')->on('alquileres')->onDelete('restrict');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('detalle_alquileres');
    }
};