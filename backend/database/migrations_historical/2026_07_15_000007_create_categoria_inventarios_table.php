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
        Schema::create('categoria_inventarios', function (Blueprint $table) {
            $table->smallIncrements('id_categoria');
            $table->smallInteger('id_inventario');
            $table->string('nombre', 80);
            $table->string('descripcion', 200)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));
            $table->integer('creado_por')->nullable();
            $table->integer('actualizado_por')->nullable();
            $table->foreign('id_inventario')->references('id_inventario')->on('inventarios')->onDelete('restrict');
            $table->foreign('creado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('actualizado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('categoria_inventarios');
    }
};