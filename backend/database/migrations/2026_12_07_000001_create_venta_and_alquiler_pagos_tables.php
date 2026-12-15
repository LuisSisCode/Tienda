<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('venta_pagos', function (Blueprint $table) {
            $table->bigIncrements('id_venta_pago');
            $table->unsignedBigInteger('id_venta');
            $table->unsignedBigInteger('id_metodo_pago');
            $table->decimal('monto', 10, 2);
            $table->timestamp('creado_en')->nullable();

            $table->foreign('id_venta')
                ->references('id_venta')
                ->on('ventas')
                ->onDelete('cascade');

            $table->foreign('id_metodo_pago')
                ->references('id_metodo_p')
                ->on('metodo_pago');

            $table->index('id_venta', 'idx_venta_pagos_id_venta');
            $table->index('id_metodo_pago', 'idx_venta_pagos_id_metodo');
        });

        Schema::create('alquiler_pagos', function (Blueprint $table) {
            $table->bigIncrements('id_alquiler_pago');
            $table->unsignedBigInteger('id_alquiler');
            $table->unsignedBigInteger('id_metodo_p');
            $table->decimal('monto', 10, 2);
            $table->timestamp('creado_en')->nullable();

            $table->foreign('id_alquiler')
                ->references('id_alquiler')
                ->on('alquileres')
                ->onDelete('cascade');

            $table->foreign('id_metodo_p')
                ->references('id_metodo_p')
                ->on('metodo_pago');

            $table->index('id_alquiler', 'idx_alquiler_pagos_id_alquiler');
            $table->index('id_metodo_p', 'idx_alquiler_pagos_id_metodo');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('alquiler_pagos');
        Schema::dropIfExists('venta_pagos');
    }
};
