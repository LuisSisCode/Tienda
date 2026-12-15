<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Clientes
        Schema::create('clientes', function (Blueprint $table) {
            $table->increments('id_cliente');
            $table->string('nombre', 100);
            $table->string('cedula_i', 20)->nullable();
            $table->string('telefono', 30)->nullable();
            $table->string('direccion', 300)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // 2. Cajas
        Schema::create('cajas', function (Blueprint $table) {
            $table->increments('id_caja');
            $table->integer('id_usuario_apertura');
            $table->integer('id_usuario_cierre')->nullable();
            $table->decimal('monto_apertura', 6, 2)->default(0);
            $table->decimal('monto_cierre', 7, 2)->nullable();
            $table->timestampTz('fecha_apertura')->default(DB::raw('now()'));
            $table->timestampTz('fecha_cierre')->nullable();
            $table->string('estado')->default('abierta'); // DB enum: estado_caja
            $table->string('observaciones', 300)->nullable();

            $table->foreign('id_usuario_apertura')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_usuario_cierre')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("
                ALTER TABLE public.cajas
                ADD CONSTRAINT chk_cajas_fecha_cierre
                CHECK ((((estado)::text = 'abierta'::text) AND (fecha_cierre IS NULL)) OR (((estado)::text = 'cerrada'::text) AND (fecha_cierre IS NOT NULL)));
            ");
            DB::statement("CREATE UNIQUE INDEX cajas_solo_una_abierta ON public.cajas USING btree (estado) WHERE ((estado)::text = 'abierta'::text);");
        }

        // 3. Ventas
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
            $table->string('estado')->default('completada'); // DB enum: estado_venta
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->decimal('monto_recibido', 7, 2)->nullable();
            $table->decimal('cambio', 7, 2)->nullable();

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_caja')->references('id_caja')->on('cajas')->onDelete('restrict');
            $table->foreign('id_metodo_pago')->references('id_metodo_p')->on('metodo_pago')->onDelete('restrict');

            $table->index('id_usuario', 'idx_ventas_id_usuario');
            $table->index('id_metodo_pago', 'idx_ventas_id_metodo_pago');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("CREATE INDEX idx_ventas_fecha_hora ON public.ventas USING btree (fecha_hora DESC);");
            DB::statement("CREATE INDEX idx_ventas_estado_fecha ON public.ventas USING btree (estado, fecha_hora DESC);");
            DB::statement("CREATE UNIQUE INDEX idx_ventas_numero_boleta ON public.ventas USING btree (numero_boleta) WHERE (numero_boleta IS NOT NULL);");
        }

        // 4. Detalle Venta
        Schema::create('detalle_venta', function (Blueprint $table) {
            $table->increments('id_detalle_v');
            $table->integer('id_venta');
            $table->integer('id_variante')->nullable();
            $table->integer('id_pieza')->nullable();
            $table->smallInteger('cantidad');
            $table->decimal('precio_unitario', 7, 2);
            $table->decimal('subtotal', 7, 2);
            $table->boolean('anulado')->default(false);
            $table->timestampTz('fecha_anulacion')->nullable();
            $table->integer('id_usuario_anulacion')->nullable();
            $table->string('motivo_anulacion', 200)->nullable();
            $table->decimal('costo_unitario', 7, 2)->nullable();

            $table->foreign('id_venta')->references('id_venta')->on('ventas')->onDelete('restrict');
            $table->foreign('id_variante')->references('id_variante')->on('variantes_producto')->onDelete('restrict');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
            $table->foreign('id_usuario_anulacion')->references('id_usuario')->on('usuarios')->onDelete('restrict');

            $table->index('id_venta', 'idx_detalle_venta_id_venta');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("
                ALTER TABLE public.detalle_venta
                ADD CONSTRAINT chk_detalle_venta_origen
                CHECK ((((id_variante IS NOT NULL) AND (id_pieza IS NULL)) OR ((id_variante IS NULL) AND (id_pieza IS NOT NULL))));
            ");
            DB::statement("CREATE INDEX idx_detalle_venta_id_variante ON public.detalle_venta USING btree (id_variante) WHERE (id_variante IS NOT NULL);");
            DB::statement("CREATE INDEX idx_detalle_venta_id_pieza ON public.detalle_venta USING btree (id_pieza) WHERE (id_pieza IS NOT NULL);");
        }

        // 5. Devoluciones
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

        // 6. Detalle Devoluciones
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

    public function down(): void
    {
        Schema::dropIfExists('detalle_devoluciones');
        Schema::dropIfExists('devoluciones');
        Schema::dropIfExists('detalle_venta');
        Schema::dropIfExists('ventas');
        Schema::dropIfExists('cajas');
        Schema::dropIfExists('clientes');
    }
};
