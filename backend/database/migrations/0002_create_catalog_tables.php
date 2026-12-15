<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Roles
        Schema::create('roles', function (Blueprint $table) {
            $table->smallIncrements('id_rol');
            $table->string('nombre', 50);
            $table->string('descripcion', 200)->nullable();
        });

        // 2. Módulos
        Schema::create('modulos', function (Blueprint $table) {
            $table->smallIncrements('id_modulo');
            $table->string('nombre', 60);
        });

        // 3. Inventarios
        Schema::create('inventarios', function (Blueprint $table) {
            $table->smallIncrements('id_inventario');
            $table->string('nombre', 100)->unique('inventarios_nombre_unique');
            $table->string('foto', 255)->nullable();
            $table->string('descripcion', 500)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // 4. Categorías de Inventario
        Schema::create('categoria_inventarios', function (Blueprint $table) {
            $table->smallIncrements('id_categoria');
            $table->smallInteger('id_inventario');
            $table->string('nombre', 100);
            $table->string('descripcion', 500)->nullable();
            $table->integer('creado_por')->nullable();
            $table->integer('actualizado_por')->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));

            $table->foreign('id_inventario')->references('id_inventario')->on('inventarios')->onDelete('restrict');
            $table->unique(['id_inventario', 'nombre'], 'categoria_inventarios_inventario_nombre_unique');
        });

        // 5. Marcas
        Schema::create('marca_p', function (Blueprint $table) {
            $table->increments('id_marca');
            $table->string('nombre', 100)->unique('marca_p_nombre_unique');
            $table->string('codigo', 20)->nullable()->unique('marca_p_codigo_unique');
            $table->string('descripcion', 500)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // 6. Tallas
        Schema::create('tallas', function (Blueprint $table) {
            $table->increments('id_talla');
            $table->string('tipo_talla', 50);
            $table->string('valor', 20);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));

            $table->index('valor', 'idx_tallas_valor');
            $table->index(['tipo_talla', 'valor'], 'idx_tallas_tipo_valor');
        });

        // Poblar catálogo de tallas
        $tallas = [];
        foreach (['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'] as $v) {
            $tallas[] = ['tipo_talla' => 'Ropa (Letras)', 'valor' => $v];
        }
        foreach (['PP', 'P', 'M', 'G', 'GG', 'XGG', 'EXG'] as $v) {
            $tallas[] = ['tipo_talla' => 'Ropa Brasil', 'valor' => $v];
        }
        for ($i = 30; $i <= 64; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Ropa Numérica', 'valor' => (string)$i];
        }
        for ($i = 24; $i <= 44; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Jeans', 'valor' => (string)$i];
        }
        for ($i = 33; $i <= 48; $i++) {
            $tallas[] = ['tipo_talla' => 'Calzado', 'valor' => (string)$i];
        }
        for ($i = 30; $i <= 56; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Brasier (Contorno)', 'valor' => (string)$i];
        }
        foreach (['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'E', 'F', 'G', 'H'] as $v) {
            $tallas[] = ['tipo_talla' => 'Brasier (Copa)', 'valor' => $v];
        }
        foreach (['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL'] as $v) {
            $tallas[] = ['tipo_talla' => 'Fajas', 'valor' => $v];
        }
        foreach (['Única', 'Unitalla', 'Ajustable', 'Universal', 'One Size'] as $v) {
            $tallas[] = ['tipo_talla' => 'Unitalla', 'valor' => $v];
        }
        foreach ($tallas as $t) {
            DB::table('tallas')->insert(array_merge($t, ['creado_en' => now()]));
        }

        // 7. Colores
        Schema::create('colores', function (Blueprint $table) {
            $table->increments('id_color');
            $table->string('nombre', 50)->unique('colores_nombre_unique');
            $table->string('codigo_hex', 7)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // Poblar catálogo de colores
        $colores = [
            ['nombre' => 'Negro', 'codigo_hex' => '#000000'],
            ['nombre' => 'Blanco', 'codigo_hex' => '#FFFFFF'],
            ['nombre' => 'Rojo', 'codigo_hex' => '#E31E24'],
            ['nombre' => 'Azul Marino', 'codigo_hex' => '#002060'],
            ['nombre' => 'Azul Francia', 'codigo_hex' => '#0070C0'],
            ['nombre' => 'Amarillo', 'codigo_hex' => '#FFC000'],
            ['nombre' => 'Verde Esmeralda', 'codigo_hex' => '#008F39'],
            ['nombre' => 'Verde Oliva', 'codigo_hex' => '#556B2F'],
            ['nombre' => 'Verde Menta', 'codigo_hex' => '#98FF98'],
            ['nombre' => 'Rosa Pastel', 'codigo_hex' => '#FFC0CB'],
            ['nombre' => 'Fucsia', 'codigo_hex' => '#FF00FF'],
            ['nombre' => 'Gris Oscuro', 'codigo_hex' => '#595959'],
            ['nombre' => 'Gris Claro', 'codigo_hex' => '#D9D9D9'],
            ['nombre' => 'Beige', 'codigo_hex' => '#F5F5DC'],
            ['nombre' => 'Nude', 'codigo_hex' => '#E3C1B4'],
            ['nombre' => 'Dorado', 'codigo_hex' => '#D4AF37'],
            ['nombre' => 'Plateado', 'codigo_hex' => '#C0C0C0'],
            ['nombre' => 'Café / Marrón', 'codigo_hex' => '#4A2711'],
            ['nombre' => 'Lila / Violeta', 'codigo_hex' => '#C8A2C8'],
            ['nombre' => 'Coral', 'codigo_hex' => '#FF7F50'],
            ['nombre' => 'Turquesa', 'codigo_hex' => '#40E0D0'],
            ['nombre' => 'Celeste', 'codigo_hex' => '#87CEEB'],
            ['nombre' => 'Naranja', 'codigo_hex' => '#FF6600'],
            ['nombre' => 'Vino / Burdeos', 'codigo_hex' => '#800020'],
            ['nombre' => 'Champán', 'codigo_hex' => '#F7E7CE'],
            ['nombre' => 'Transparente', 'codigo_hex' => null]
        ];
        foreach ($colores as $c) {
            DB::table('colores')->insert(array_merge($c, ['creado_en' => now()]));
        }

        // 8. Métodos de Pago
        Schema::create('metodo_pago', function (Blueprint $table) {
            $table->smallIncrements('id_metodo_p');
            $table->string('nombre', 50)->unique('metodo_pago_nombre_unique');
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // 9. Categorías Financieras
        Schema::create('categoria_financiero', function (Blueprint $table) {
            $table->smallIncrements('id_movimiento');
            $table->string('nombre', 60)->unique('categoria_financiero_nombre_unique');
            $table->string('tipo'); // DB enum: tipo_movimiento_fin
            $table->string('clasificacion')->nullable(); // DB enum: clasificacion_gasto
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('categoria_financiero');
        Schema::dropIfExists('metodo_pago');
        Schema::dropIfExists('colores');
        Schema::dropIfExists('tallas');
        Schema::dropIfExists('marca_p');
        Schema::dropIfExists('categoria_inventarios');
        Schema::dropIfExists('inventarios');
        Schema::dropIfExists('modulos');
        Schema::dropIfExists('roles');
    }
};
