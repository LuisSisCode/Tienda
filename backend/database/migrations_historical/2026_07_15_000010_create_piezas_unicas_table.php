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
        Schema::create('piezas_unicas', function (Blueprint $table) {
            $table->increments('id_pieza');
            $table->integer('id_producto');
            $table->string('codigo_barra', 50);
            $table->string('talla', 10)->nullable();
            $table->string('color', 30)->nullable();
            $table->string('estado')->default('disponible'); // DB type: estado_pieza
            $table->decimal('precio_venta', 7, 2)->nullable();
            $table->decimal('precio_alquiler', 6, 2)->nullable();
            $table->timestampTz('fecha_ingreso')->default(DB::raw('now()'));
            $table->string('notas', 300)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('piezas_unicas');
    }
};