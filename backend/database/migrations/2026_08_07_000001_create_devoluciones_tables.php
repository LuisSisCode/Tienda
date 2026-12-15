<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('devoluciones')) {
            Schema::create('devoluciones', function (Blueprint $table) {
                $table->increments('id_devolucion');
                $table->integer('id_venta');
                $table->integer('id_usuario');
                $table->integer('id_caja');
                $table->decimal('monto_reembolso', 7, 2);
                $table->string('motivo', 250);
                $table->timestampTz('fecha_devolucion')->default(DB::raw('now()'));
                $table->timestampTz('creado_en')->default(DB::raw('now()'));

                $table->foreign('id_venta')->references('id_venta')->on('ventas')->onDelete('restrict');
                $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
                $table->foreign('id_caja')->references('id_caja')->on('cajas')->onDelete('restrict');
            });
        }

        if (!Schema::hasTable('detalle_devoluciones')) {
            Schema::create('detalle_devoluciones', function (Blueprint $table) {
                $table->increments('id_detalle_devolucion');
                $table->integer('id_devolucion');
                $table->integer('id_detalle_v');
                $table->smallInteger('cantidad');
                $table->decimal('monto_devuelto', 7, 2);

                $table->foreign('id_devolucion')->references('id_devolucion')->on('devoluciones')->onDelete('cascade');
                $table->foreign('id_detalle_v')->references('id_detalle_v')->on('detalle_venta')->onDelete('restrict');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('detalle_devoluciones');
        Schema::dropIfExists('devoluciones');
    }
};
