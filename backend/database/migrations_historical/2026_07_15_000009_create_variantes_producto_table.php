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
        Schema::create('variantes_producto', function (Blueprint $table) {
            $table->increments('id_variante');
            $table->integer('id_producto');
            $table->string('talla', 10)->nullable();
            $table->string('color', 30)->nullable();
            $table->string('codigo_barra', 50);
            $table->smallInteger('stock_actual')->default(0);
            $table->decimal('precio_venta', 7, 2)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('variantes_producto');
    }
};