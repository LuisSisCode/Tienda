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
        Schema::create('ventas', function (Blueprint $table) {
            $table->increments('id_venta');
            $table->integer('numero_boleta')->default(DB::raw("nextval('seq_numero_boleta'::regclass)"));
            $table->integer('id_usuario');
            $table->integer('id_caja')->nullable();
            $table->smallInteger('id_metodo_pago')->nullable();
            $table->timestampTz('fecha_hora')->default(DB::raw('now()'));
            $table->decimal('subtotal', 7, 2);
            $table->decimal('descuento', 4, 2)->default(0);
            $table->decimal('total', 7, 2);
            $table->string('estado')->default('completada'); // DB type: estado_venta
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_caja')->references('id_caja')->on('cajas')->onDelete('restrict');
            $table->foreign('id_metodo_pago')->references('id_metodo_p')->on('metodo_pago')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ventas');
    }
};