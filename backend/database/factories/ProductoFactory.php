<?php

namespace Database\Factories;

use App\Models\CategoriaInventario;
use App\Models\Producto;
use App\Models\Usuario;
use Illuminate\Database\Eloquent\Factories\Factory;

class ProductoFactory extends Factory
{
    protected $model = Producto::class;

    public function definition(): array
    {
        return [
            'id_categoria'         => CategoriaInventario::factory(),
            'nombre_p'             => fake()->unique()->words(3, true) . ' ' . fake()->colorName(),
            'descripcion'          => fake()->optional(0.7)->sentence(10),
            'tipo_manejo'          => 'stock',
            'permite_alquiler'     => false,
            'precio_compra'        => fake()->optional(0.8)->randomFloat(2, 50, 500),
            'precio_venta_base'    => fake()->randomFloat(2, 100, 1500),
            'precio_alquiler_base' => null,
            'stock_minimo'         => fake()->numberBetween(1, 5),
            'activo'               => true,
            'creado_por'           => null,
            'actualizado_por'      => null,
        ];
    }

    /**
     * Producto con manejo por stock (tallas/colores con variantes).
     */
    public function conStock(): static
    {
        return $this->state(fn () => [
            'tipo_manejo'          => 'stock',
            'permite_alquiler'     => false,
            'precio_alquiler_base' => null,
        ]);
    }

    /**
     * Producto de pieza única (vestidos de novia individuales).
     */
    public function piezaUnica(): static
    {
        return $this->state(fn () => [
            'tipo_manejo'          => 'pieza_unica',
            'permite_alquiler'     => true,
            'precio_alquiler_base' => fake()->randomFloat(2, 50, 300),
            'precio_venta_base'    => fake()->randomFloat(2, 200, 2000),
        ]);
    }

    /**
     * Producto de pieza única que permite alquiler.
     */
    public function alquilable(): static
    {
        return $this->state(fn () => [
            'tipo_manejo'          => 'pieza_unica',
            'permite_alquiler'     => true,
            'precio_alquiler_base' => fake()->randomFloat(2, 80, 400),
        ]);
    }

    /**
     * Producto de pieza única que NO permite alquiler (solo venta).
     */
    public function soloVenta(): static
    {
        return $this->state(fn () => [
            'tipo_manejo'          => 'pieza_unica',
            'permite_alquiler'     => false,
            'precio_alquiler_base' => null,
        ]);
    }

    /**
     * Producto inactivo (dado de baja).
     */
    public function inactivo(): static
    {
        return $this->state(fn () => ['activo' => false]);
    }
}
