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
        Schema::create('compras', function (Blueprint $table) {
            $table->increments('id_compra');
            $table->integer('id_usuario');
            $table->timestampTz('fecha_compra')->default(DB::raw('now()'));
            $table->decimal('monto_total', 10, 2);
            $table->string('metodo_pago', 50);
            $table->string('proveedor_nota', 150)->nullable();
            $table->string('notas', 500)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });

        Schema::create('detalle_compras', function (Blueprint $table) {
            $table->increments('id_detalle_compra');
            $table->integer('id_compra');
            $table->integer('id_producto');
            $table->integer('id_variante')->nullable();
            $table->integer('cantidad');
            $table->decimal('precio_compra_unitario', 7, 2);
            $table->decimal('subtotal', 10, 2);

            $table->foreign('id_compra')->references('id_compra')->on('compras')->onDelete('cascade');
            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
            $table->foreign('id_variante')->references('id_variante')->on('variantes_producto')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('detalle_compras');
        Schema::dropIfExists('compras');
    }
};
