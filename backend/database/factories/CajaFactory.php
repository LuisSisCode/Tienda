<?php

namespace Database\Factories;

use App\Models\Caja;
use App\Models\Usuario;
use Illuminate\Database\Eloquent\Factories\Factory;

class CajaFactory extends Factory
{
    protected $model = Caja::class;

    public function definition(): array
    {
        return [
            'id_usuario_apertura' => 1, // Se reemplaza en el Seeder con el ID del admin real
            'id_usuario_cierre'   => null,
            'monto_apertura'      => fake()->randomFloat(2, 0, 500),
            'monto_cierre'        => null,
            'fecha_apertura'      => now()->subHours(2),
            'fecha_cierre'        => null,
            'estado'              => 'abierta',
            'observaciones'       => 'Apertura de caja de prueba.',
        ];
    }

    /**
     * Caja actualmente abierta (para tests que requieren venta/alquiler).
     */
    public function abierta(): static
    {
        return $this->state(fn () => [
            'estado'      => 'abierta',
            'fecha_cierre'      => null,
            'id_usuario_cierre' => null,
            'monto_cierre'      => null,
        ]);
    }

    /**
     * Caja ya cerrada (histórico).
     */
    public function cerrada(int $idUsuarioCierre = 1): static
    {
        return $this->state(fn () => [
            'estado'              => 'cerrada',
            'id_usuario_cierre'   => $idUsuarioCierre,
            'monto_cierre'        => fake()->randomFloat(2, 100, 2000),
            'fecha_cierre'        => now()->subMinutes(30),
            'observaciones'       => "CIERRE DE CAJA AUDITADO.\n- Prueba de cierre.",
        ]);
    }
}
