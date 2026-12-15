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
        Schema::create('detalle_venta', function (Blueprint $table) {
            $table->increments('id_detalle_v');
            $table->integer('id_venta');
            $table->integer('id_variante')->nullable();
            $table->integer('id_pieza')->nullable();
            $table->smallInteger('cantidad')->default(1);
            $table->decimal('precio_unitario', 7, 2);
            $table->decimal('subtotal', 7, 2);
            $table->boolean('anulado')->default(false);
            $table->timestampTz('fecha_anulacion')->nullable();
            $table->integer('id_usuario_anulacion')->nullable();
            $table->string('motivo_anulacion', 300)->nullable();
            $table->foreign('id_venta')->references('id_venta')->on('ventas')->onDelete('restrict');
            $table->foreign('id_variante')->references('id_variante')->on('variantes_producto')->onDelete('restrict');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
            $table->foreign('id_usuario_anulacion')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('detalle_venta');
    }
};