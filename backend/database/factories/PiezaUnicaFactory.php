<?php

namespace Database\Factories;

use App\Models\Color;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Talla;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class PiezaUnicaFactory extends Factory
{
    protected $model = PiezaUnica::class;

    public function definition(): array
    {
        $tallaModel = Talla::inRandomOrder()->first() ?? Talla::firstOrCreate(['valor' => 'M'], ['tipo_talla' => 'Ropa (Letras)']);
        $colorModel = Color::inRandomOrder()->first() ?? Color::firstOrCreate(['nombre' => 'Champán']);

        return [
            'id_producto'     => Producto::factory()->piezaUnica(),
            'codigo_barra'    => 'PZ-' . strtoupper(Str::random(4)) . fake()->unique()->numerify('####'),
            'id_talla'        => $tallaModel->id_talla,
            'id_color'        => $colorModel->id_color,
            'estado'          => 'disponible',
            'precio_venta'    => fake()->optional(0.7)->randomFloat(2, 150, 2500),
            'precio_alquiler' => fake()->optional(0.8)->randomFloat(2, 50, 500),
            'fecha_ingreso'   => fake()->dateTimeBetween('-2 years', 'now'),
            'notas'           => fake()->optional(0.3)->sentence(),
        ];
    }

    /**
     * Pieza disponible para venta o alquiler.
     */
    public function disponible(): static
    {
        return $this->state(fn () => ['estado' => 'disponible']);
    }

    /**
     * Pieza actualmente alquilada.
     */
    public function alquilada(): static
    {
        return $this->state(fn () => ['estado' => 'alquilada']);
    }

    /**
     * Pieza vendida (ya no disponible).
     */
    public function vendida(): static
    {
        return $this->state(fn () => ['estado' => 'vendida']);
    }

    /**
     * Pieza en mantenimiento/reparación.
     */
    public function enMantenimiento(): static
    {
        return $this->state(fn () => [
            'estado' => 'en_mantenimiento',
            'notas'  => 'Enviada a taller para limpieza/reparación.',
        ]);
    }

    /**
     * Pieza dada de baja.
     */
    public function baja(): static
    {
        return $this->state(fn () => [
            'estado' => 'baja',
            'notas'  => 'Pieza retirada del inventario por daño irreparable.',
        ]);
    }

    /**
     * Pieza con precio de alquiler explícito (para calcular totales).
     */
    public function conPrecioAlquiler(float $precio): static
    {
        return $this->state(fn () => ['precio_alquiler' => $precio]);
    }
}
