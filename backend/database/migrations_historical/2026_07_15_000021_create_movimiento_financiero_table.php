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
        Schema::create('movimiento_financiero', function (Blueprint $table) {
            $table->increments('id_financiero');
            $table->smallInteger('id_movimiento');
            $table->integer('id_usuario');
            $table->integer('id_venta')->nullable();
            $table->integer('id_alquiler')->nullable();
            $table->decimal('monto', 7, 2);
            $table->string('descripcion', 200);
            $table->string('numero_comprobante', 50)->nullable();
            $table->timestampTz('fecha')->default(DB::raw('now()'));
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_movimiento')->references('id_movimiento')->on('categoria_financiero')->onDelete('restrict');
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_venta')->references('id_venta')->on('ventas')->onDelete('restrict');
            $table->foreign('id_alquiler')->references('id_alquiler')->on('alquileres')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('movimiento_financiero');
    }
};