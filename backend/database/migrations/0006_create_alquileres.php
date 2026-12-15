<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Garantías Alquiler
        Schema::create('garantias_alquiler', function (Blueprint $table) {
            $table->increments('id_garantia');
            $table->string('tipo')->default('efectivo'); // DB enum: tipo_garantia
            $table->decimal('monto', 7, 2)->nullable();
            $table->boolean('devuelto')->default(false);
            $table->string('detalle', 200)->nullable();
        });

        // 2. Alquileres
        Schema::create('alquileres', function (Blueprint $table) {
            $table->increments('id_alquiler');
            $table->integer('id_cliente');
            $table->integer('id_usuario');
            $table->integer('id_garantia')->nullable();
            $table->smallInteger('id_metodo_p')->nullable();
            $table->timestampTz('fecha_alquiler')->default(DB::raw('now()'));
            $table->timestampTz('fecha_devolucion_estimada');
            $table->timestampTz('fecha_devolucion_real')->nullable();
            $table->decimal('multa_retraso', 6, 2)->default(0);
            $table->decimal('multa_danio', 6, 2)->default(0);
            $table->string('estado')->default('activo'); // DB enum: estado_alquiler
            $table->decimal('total_alquiler', 6, 2);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->decimal('monto_recibido', 7, 2)->nullable();
            $table->decimal('cambio', 7, 2)->nullable();

            $table->foreign('id_cliente')->references('id_cliente')->on('clientes')->onDelete('restrict');
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_garantia')->references('id_garantia')->on('garantias_alquiler')->onDelete('restrict');
            $table->foreign('id_metodo_p')->references('id_metodo_p')->on('metodo_pago')->onDelete('restrict');
        });

        // 3. Detalle Alquileres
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

    public function down(): void
    {
        Schema::dropIfExists('detalle_alquileres');
        Schema::dropIfExists('alquileres');
        Schema::dropIfExists('garantias_alquiler');
    }
};
