<?php

namespace Database\Factories;

use App\Models\GarantiaAlquiler;
use Illuminate\Database\Eloquent\Factories\Factory;

class GarantiaAlquilerFactory extends Factory
{
    protected $model = GarantiaAlquiler::class;

    public function definition(): array
    {
        return [
            'tipo'     => 'efectivo',
            'monto'    => fake()->randomFloat(2, 50, 500),
            'devuelto' => false,
            'detalle'  => null,
        ];
    }

    /**
     * Garantía en efectivo.
     */
    public function efectivo(float $monto = 100.00): static
    {
        return $this->state(fn () => [
            'tipo'    => 'efectivo',
            'monto'   => $monto,
            'detalle' => null,
        ]);
    }

    /**
     * Garantía con prenda de identidad (cédula retenida).
     */
    public function prendaIdentidad(): static
    {
        return $this->state(fn () => [
            'tipo'    => 'prenda_identidad',
            'monto'   => 0.00,
            'detalle' => 'Cédula de identidad retenida hasta la devolución.',
        ]);
    }

    /**
     * Garantía de otro tipo.
     */
    public function otro(): static
    {
        return $this->state(fn () => [
            'tipo'    => 'otro',
            'monto'   => fake()->randomFloat(2, 20, 200),
            'detalle' => fake()->sentence(),
        ]);
    }

    /**
     * Garantía ya devuelta al cliente.
     */
    public function devuelta(): static
    {
        return $this->state(fn () => ['devuelto' => true]);
    }
}
