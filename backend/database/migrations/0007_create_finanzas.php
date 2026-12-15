<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Movimiento Financiero
        Schema::create('movimiento_financiero', function (Blueprint $table) {
            $table->increments('id_financiero');
            $table->smallInteger('id_movimiento');
            $table->integer('id_usuario');
            $table->integer('id_venta')->nullable();
            $table->integer('id_alquiler')->nullable();
            $table->decimal('monto', 7, 2);
            $table->string('descripcion', 250);
            $table->string('numero_comprobante', 50)->nullable();
            $table->timestampTz('fecha')->default(DB::raw('now()'));

            $table->foreign('id_movimiento')->references('id_movimiento')->on('categoria_financiero')->onDelete('restrict');
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_venta')->references('id_venta')->on('ventas')->onDelete('restrict');
            $table->foreign('id_alquiler')->references('id_alquiler')->on('alquileres')->onDelete('restrict');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("
                ALTER TABLE public.movimiento_financiero
                ADD CONSTRAINT chk_movimiento_financiero_origen
                CHECK ((((id_venta IS NOT NULL) AND (id_alquiler IS NULL)) OR ((id_venta IS NULL) AND (id_alquiler IS NOT NULL)) OR ((id_venta IS NULL) AND (id_alquiler IS NULL))));
            ");
        }

        // 2. Compras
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

        // 3. Detalle Compras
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

    public function down(): void
    {
        Schema::dropIfExists('detalle_compras');
        Schema::dropIfExists('compras');
        Schema::dropIfExists('movimiento_financiero');
    }
};
