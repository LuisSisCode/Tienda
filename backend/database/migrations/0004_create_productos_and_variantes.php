<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Productos
        Schema::create('productos', function (Blueprint $table) {
            $table->increments('id_producto');
            $table->smallInteger('id_categoria');
            $table->integer('id_marca')->nullable();
            $table->string('nombre_p', 150);
            $table->string('descripcion', 1000)->nullable();
            $table->string('tipo_manejo'); // DB enum: tipo_manejo_producto
            $table->boolean('permite_alquiler')->default(false);
            $table->decimal('precio_compra', 7, 2)->nullable();
            $table->decimal('precio_venta_base', 7, 2);
            $table->decimal('precio_alquiler_base', 6, 2)->nullable();
            $table->smallInteger('stock_minimo')->default(2);
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));
            $table->integer('creado_por')->nullable();
            $table->integer('actualizado_por')->nullable();

            $table->foreign('id_categoria')->references('id_categoria')->on('categoria_inventarios')->onDelete('restrict');
            $table->foreign('id_marca')->references('id_marca')->on('marca_p')->onDelete('restrict');
            $table->foreign('creado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('actualizado_por')->references('id_usuario')->on('usuarios')->onDelete('restrict');

            $table->index(['id_categoria', 'activo'], 'idx_productos_categoria_activo');
            $table->index('tipo_manejo', 'idx_productos_tipo_manejo');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("CREATE INDEX idx_productos_creado_en ON public.productos USING btree (creado_en DESC);");
            DB::statement("CREATE INDEX idx_productos_nombre_trgm ON public.productos USING gin (nombre_p public.gin_trgm_ops);");
            DB::statement("CREATE INDEX idx_productos_descripcion_trgm ON public.productos USING gin (descripcion public.gin_trgm_ops);");
            DB::statement("CREATE INDEX idx_productos_activo ON public.productos USING btree (activo) WHERE (activo = true);");
            DB::statement("CREATE INDEX idx_productos_permite_alquiler ON public.productos USING btree (permite_alquiler) WHERE (permite_alquiler = true);");
        }

        // 2. Variantes de Producto
        Schema::create('variantes_producto', function (Blueprint $table) {
            $table->increments('id_variante');
            $table->integer('id_producto');
            $table->string('codigo_barra', 50);
            $table->smallInteger('stock_actual')->default(0);
            $table->decimal('precio_venta', 7, 2)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->integer('id_talla')->nullable();
            $table->integer('id_color')->nullable();

            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
            $table->foreign('id_talla')->references('id_talla')->on('tallas')->onDelete('restrict');
            $table->foreign('id_color')->references('id_color')->on('colores')->onDelete('restrict');

            $table->unique('codigo_barra', 'idx_variantes_codigo_barra_unique');
            $table->index('id_talla', 'idx_variantes_id_talla');
            $table->index('id_color', 'idx_variantes_id_color');
            $table->index(['id_producto', 'activo'], 'idx_variantes_producto_activo');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("CREATE INDEX idx_variantes_activo ON public.variantes_producto USING btree (activo) WHERE (activo = true);");
            DB::statement("CREATE UNIQUE INDEX idx_variantes_producto_talla_color_unique ON public.variantes_producto USING btree (id_producto, id_talla, id_color) WHERE ((id_talla IS NOT NULL) AND (id_color IS NOT NULL));");
        }

        // 3. Piezas Únicas
        Schema::create('piezas_unicas', function (Blueprint $table) {
            $table->increments('id_pieza');
            $table->integer('id_producto');
            $table->string('codigo_barra', 50);
            $table->string('estado')->default('disponible'); // DB enum: estado_pieza
            $table->decimal('precio_venta', 7, 2)->nullable();
            $table->decimal('precio_alquiler', 6, 2)->nullable();
            $table->timestampTz('fecha_ingreso')->default(DB::raw('now()'));
            $table->string('notas', 300)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->integer('id_talla')->nullable();
            $table->integer('id_color')->nullable();

            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
            $table->foreign('id_talla')->references('id_talla')->on('tallas')->onDelete('restrict');
            $table->foreign('id_color')->references('id_color')->on('colores')->onDelete('restrict');

            $table->unique('codigo_barra', 'idx_piezas_unicas_codigo_barra_unique');
            $table->index('id_talla', 'idx_piezas_id_talla');
            $table->index('id_color', 'idx_piezas_id_color');
        });

        // 4. Fotos Producto
        Schema::create('fotos_producto', function (Blueprint $table) {
            $table->increments('id_foto');
            $table->integer('id_producto')->nullable();
            $table->integer('id_variante')->nullable();
            $table->integer('id_pieza')->nullable();
            $table->string('url', 300);
            $table->string('tipo_foto')->default('otra'); // DB enum: tipo_foto
            $table->boolean('es_principal')->default(false);
            $table->smallInteger('orden')->default(0);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));

            $table->foreign('id_producto')->references('id_producto')->on('productos')->onDelete('restrict');
            $table->foreign('id_variante')->references('id_variante')->on('variantes_producto')->onDelete('restrict');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("
                ALTER TABLE public.fotos_producto
                ADD CONSTRAINT chk_fotos_producto_origen
                CHECK ((((id_producto IS NOT NULL)::integer + (id_variante IS NOT NULL)::integer) + (id_pieza IS NOT NULL)::integer) = 1);
            ");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('fotos_producto');
        Schema::dropIfExists('piezas_unicas');
        Schema::dropIfExists('variantes_producto');
        Schema::dropIfExists('productos');
    }
};
