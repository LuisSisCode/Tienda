<?php

namespace Database\Factories;

use App\Models\Color;
use App\Models\Producto;
use App\Models\Talla;
use App\Models\VarianteProducto;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class VarianteProductoFactory extends Factory
{
    protected $model = VarianteProducto::class;

    public function definition(): array
    {
        $tallaModel = Talla::inRandomOrder()->first() ?? Talla::firstOrCreate(['valor' => 'M'], ['tipo_talla' => 'Ropa (Letras)']);
        $colorModel = Color::inRandomOrder()->first() ?? Color::firstOrCreate(['nombre' => 'Negro']);

        return [
            'id_producto'  => Producto::factory()->conStock(),
            'id_talla'     => $tallaModel->id_talla,
            'id_color'     => $colorModel->id_color,
            'codigo_barra' => strtoupper(Str::random(3)) . fake()->unique()->numerify('######'),
            'stock_actual' => fake()->numberBetween(0, 20),
            'precio_venta' => fake()->optional(0.6)->randomFloat(2, 80, 1200),
            'activo'       => true,
        ];
    }

    /**
     * Variante con stock disponible (al menos 1 unidad).
     */
    public function conStock(): static
    {
        return $this->state(fn () => [
            'stock_actual' => fake()->numberBetween(1, 15),
            'activo'       => true,
        ]);
    }

    /**
     * Variante sin stock (agotada).
     */
    public function sinStock(): static
    {
        return $this->state(fn () => ['stock_actual' => 0]);
    }

    /**
     * Variante inactiva.
     */
    public function inactiva(): static
    {
        return $this->state(fn () => [
            'activo'       => false,
            'stock_actual' => 0,
        ]);
    }

    /**
     * Variante con precio propio diferente al base.
     */
    public function conPrecioPropio(): static
    {
        return $this->state(fn () => [
            'precio_venta' => fake()->randomFloat(2, 100, 1500),
        ]);
    }
}
