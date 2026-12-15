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
            $table->string('estado')->default('activo'); // DB type: estado_alquiler
            $table->decimal('total_alquiler', 6, 2);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_cliente')->references('id_cliente')->on('clientes')->onDelete('restrict');
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_garantia')->references('id_garantia')->on('garantias_alquiler')->onDelete('restrict');
            $table->foreign('id_metodo_p')->references('id_metodo_p')->on('metodo_pago')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('alquileres');
    }
};