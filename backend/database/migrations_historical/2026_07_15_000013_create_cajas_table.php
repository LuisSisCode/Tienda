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
        Schema::create('cajas', function (Blueprint $table) {
            $table->increments('id_caja');
            $table->integer('id_usuario_apertura');
            $table->integer('id_usuario_cierre')->nullable();
            $table->decimal('monto_apertura', 6, 2)->default(0);
            $table->decimal('monto_cierre', 7, 2)->nullable();
            $table->timestampTz('fecha_apertura')->default(DB::raw('now()'));
            $table->timestampTz('fecha_cierre')->nullable();
            $table->string('estado')->default('abierta'); // DB type: estado_caja
            $table->string('observaciones', 300)->nullable();
            $table->foreign('id_usuario_apertura')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_usuario_cierre')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('cajas');
    }
};