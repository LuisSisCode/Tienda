<?php

namespace Database\Factories;

use App\Models\Cliente;
use Illuminate\Database\Eloquent\Factories\Factory;

class ClienteFactory extends Factory
{
    protected $model = Cliente::class;

    public function definition(): array
    {
        $prefijo = fake()->randomElement(['V', 'E', 'J']);
        $numero  = fake()->unique()->numerify('#######');

        return [
            'nombre'    => fake()->name(),
            'telefono'  => fake()->optional(0.8)->numerify('+58 41#-###-####'),
            'cedula_i'  => fake()->optional(0.7)->passthrough("{$prefijo}-{$numero}"),
            'direccion' => fake()->optional(0.5)->address(),
        ];
    }

    /**
     * Cliente sin cédula (cliente informal / de paso).
     */
    public function sinCedula(): static
    {
        return $this->state(fn () => [
            'cedula_i'  => null,
            'telefono'  => null,
            'direccion' => null,
        ]);
    }

    /**
     * Cliente con todos los datos completos.
     */
    public function completo(): static
    {
        return $this->state(function () {
            $prefijo = fake()->randomElement(['V', 'E']);
            $numero  = fake()->unique()->numerify('########');
            return [
                'telefono'  => '+58 412-' . fake()->numerify('###-####'),
                'cedula_i'  => "{$prefijo}-{$numero}",
                'direccion' => fake()->streetAddress() . ', ' . fake()->city(),
            ];
        });
    }
}
