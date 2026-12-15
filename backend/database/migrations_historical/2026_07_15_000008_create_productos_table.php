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
        Schema::create('productos', function (Blueprint $table) {
            $table->increments('id_producto');
            $table->smallInteger('id_categoria');
            $table->integer('id_marca')->nullable();
            $table->string('nombre_p', 150);
            $table->string('descripcion', 1000)->nullable();
            $table->string('tipo_manejo'); // DB type: tipo_manejo_producto
            $table->boolean('permite_alquiler')->default(false);
            $table->decimal('precio_compra', 7, 2)->nullable();
            $table->decimal('precio_venta_base', 7, 2);
            $table->decimal('precio_alquiler_base', 6, 2)->nullable();
            $table->smallInteger('stock_minimo')->default(2);
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));
            $table->integer('creado_por')->nullable();
            $table->integer('actualizado_por')->nullable();
            $table->foreign('id_categoria')->references('id_categoria')->on('categoria_inventarios')->onDelete('restrict');
            $table->foreign('id_marca')->references('id_marca')->on('marca_p')->onDelete('restrict');
            $table->foreign('creado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('actualizado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('productos');
    }
};