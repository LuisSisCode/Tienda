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
        Schema::create('marca_p', function (Blueprint $table) {
            $table->increments('id_marca');
            $table->string('codigo', 10)->unique();
            $table->string('nombre', 80)->unique();
            $table->string('descripcion', 200)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));
        });

        // Sembrar marcas por defecto
        $marcas = [
            // Fajas y Lencería Colombiana
            [
                'codigo' => 'LEONIS',
                'nombre' => 'Leonisa',
                'descripcion' => 'Fajas, lencería y ropa interior de alta calidad (Colombia)',
            ],
            [
                'codigo' => 'ANCHER',
                'nombre' => 'Ann Chery',
                'descripcion' => 'Fajas moldeadoras y reductoras de látex (Colombia)',
            ],
            [
                'codigo' => 'DIANGE',
                'nombre' => 'Diane & Geordi',
                'descripcion' => 'Fajas post-quirúrgicas y ropa interior (Colombia)',
            ],
            [
                'codigo' => 'SALOME',
                'nombre' => 'Fajas Salomé',
                'descripcion' => 'Fajas moldeadoras de compresión (Colombia)',
            ],
            // Moda y Calzado Brasileño
            [
                'codigo' => 'LUP001',
                'nombre' => 'Lupo',
                'descripcion' => 'Ropa deportiva, interior y calcetería (Brasil)',
            ],
            [
                'codigo' => 'FARMR0',
                'nombre' => 'Farm Rio',
                'descripcion' => 'Ropa casual colorida y estampados exóticos (Brasil)',
            ],
            [
                'codigo' => 'VIZZAN',
                'nombre' => 'Vizzano',
                'descripcion' => 'Calzado de moda brasileña para dama (Brasil)',
            ],
            [
                'codigo' => 'MELISS',
                'nombre' => 'Melissa',
                'descripcion' => 'Calzado de diseño fabricado en plástico reciclable (Brasil)',
            ],
            // Marcas Internacionales Generales
            [
                'codigo' => 'ADIDAS',
                'nombre' => 'Adidas',
                'descripcion' => 'Ropa y calzado deportivo',
            ],
            [
                'codigo' => 'NIKE01',
                'nombre' => 'Nike',
                'descripcion' => 'Artículos deportivos y ropa de alto rendimiento',
            ],
            [
                'codigo' => 'ZARA01',
                'nombre' => 'Zara',
                'descripcion' => 'Moda rápida y tendencias mundiales',
            ],
            [
                'codigo' => 'HM0001',
                'nombre' => 'H&M',
                'descripcion' => 'Ropa accesible y moda casual',
            ],
        ];

        foreach ($marcas as $marca) {
            DB::table('marca_p')->insert(array_merge($marca, [
                'creado_en' => now(),
                'actualizado_en' => now(),
            ]));
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('marca_p');
    }
};
