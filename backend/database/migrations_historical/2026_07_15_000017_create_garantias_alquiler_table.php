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
        Schema::create('garantias_alquiler', function (Blueprint $table) {
            $table->increments('id_garantia');
            $table->string('tipo')->default('efectivo'); // DB type: tipo_garantia
            $table->decimal('monto', 7, 2)->nullable();
            $table->boolean('devuelto')->default(false);
            $table->string('detalle', 200)->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('garantias_alquiler');
    }
};