<?php

namespace Database\Factories;

use App\Models\CategoriaFinanciero;
use Illuminate\Database\Eloquent\Factories\Factory;

class CategoriaFinancieroFactory extends Factory
{
    protected $model = CategoriaFinanciero::class;

    public function definition(): array
    {
        return [
            'nombre'        => fake()->unique()->words(2, true),
            'tipo'          => 'egreso',
            'clasificacion' => 'corriente',
        ];
    }

    /**
     * Categoría de tipo ingreso.
     */
    public function ingreso(): static
    {
        return $this->state(fn () => [
            'tipo'          => 'ingreso',
            'clasificacion' => null,
        ]);
    }

    /**
     * Categoría de egreso corriente (gastos operativos del día a día).
     */
    public function egresoCorriente(): static
    {
        return $this->state(fn () => [
            'tipo'          => 'egreso',
            'clasificacion' => 'corriente',
        ]);
    }

    /**
     * Categoría de egreso no corriente (inversiones, equipos).
     */
    public function egresoNoCorriente(): static
    {
        return $this->state(fn () => [
            'tipo'          => 'egreso',
            'clasificacion' => 'no_corriente',
        ]);
    }

    /**
     * Categoría de retiro personal.
     */
    public function retiroPersonal(): static
    {
        return $this->state(fn () => [
            'tipo'          => 'egreso',
            'clasificacion' => 'retiro_personal',
        ]);
    }

    /**
     * Categoría predefinida de Ventas de Productos.
     */
    public function ventaProductos(): static
    {
        return $this->state(fn () => [
            'nombre'        => 'Venta de Productos',
            'tipo'          => 'ingreso',
            'clasificacion' => null,
        ]);
    }

    /**
     * Categoría predefinida de Alquiler de Prendas.
     */
    public function alquilerPrendas(): static
    {
        return $this->state(fn () => [
            'nombre'        => 'Alquiler de Prendas',
            'tipo'          => 'ingreso',
            'clasificacion' => null,
        ]);
    }

    /**
     * Categoría predefinida de Reversiones de Venta.
     */
    public function reversionVenta(): static
    {
        return $this->state(fn () => [
            'nombre'        => 'Reversión / Devolución de Venta',
            'tipo'          => 'egreso',
            'clasificacion' => 'corriente',
        ]);
    }

    /**
     * Categoría predefinida de Devoluciones y Cambios (usada por fn_revertir_detalle_venta de PostgreSQL).
     */
    public function devolucionesCambios(): static
    {
        return $this->state(fn () => [
            'nombre'        => 'Devoluciones y Cambios',
            'tipo'          => 'egreso',
            'clasificacion' => 'corriente',
        ]);
    }
}
