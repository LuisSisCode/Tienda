<?php

namespace Database\Factories;

use App\Models\Inventario;
use Illuminate\Database\Eloquent\Factories\Factory;

class InventarioFactory extends Factory
{
    protected $model = Inventario::class;

    public function definition(): array
    {
        static $nombres = [
            'Vestidos de Novia', 'Vestidos de Quinceañera', 'Trajes Masculinos',
            'Accesorios', 'Calzado', 'Velos y Tocados', 'Trajes de Dama de Honor',
            'Vestidos de Fiesta', 'Complementos Nupciales', 'Prendas de Ceremonia',
        ];

        return [
            'nombre'      => fake()->unique()->words(3, true),
            'foto'        => null,
            'descripcion' => fake()->optional()->sentence(),
            'activo'      => true,
        ];
    }

    /**
     * Inventario inactivo (dado de baja).
     */
    public function inactivo(): static
    {
        return $this->state(fn () => ['activo' => false]);
    }
}
