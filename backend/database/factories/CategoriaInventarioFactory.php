<?php

namespace Database\Factories;

use App\Models\CategoriaInventario;
use App\Models\Inventario;
use Illuminate\Database\Eloquent\Factories\Factory;

class CategoriaInventarioFactory extends Factory
{
    protected $model = CategoriaInventario::class;

    public function definition(): array
    {
        static $nombres = [
            'Vestidos de Novia Corte A',
            'Vestidos de Novia Princesa',
            'Vestidos de Quinceañera',
            'Trajes de Novio',
            'Vestidos de Damas de Honor',
            'Trajes de Niños Pajes',
            'Accesorios Nupciales',
            'Velos y Tocados',
            'Calzado Formal',
            'Fajas y Corsés',
        ];

        return [
            'id_inventario' => Inventario::factory(),
            'nombre'        => fake()->unique()->randomElement($nombres),
            'descripcion'   => fake()->optional(0.6)->sentence(),
            'creado_por'    => null,
            'actualizado_por' => null,
        ];
    }
}
