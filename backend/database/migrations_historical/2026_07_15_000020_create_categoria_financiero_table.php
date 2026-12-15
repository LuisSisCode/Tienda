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
        Schema::create('categoria_financiero', function (Blueprint $table) {
            $table->smallIncrements('id_movimiento');
            $table->string('nombre', 60);
            $table->string('tipo'); // DB type: tipo_movimiento_fin
            $table->string('clasificacion')->nullable(); // DB type: clasificacion_gasto
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('categoria_financiero');
    }
};