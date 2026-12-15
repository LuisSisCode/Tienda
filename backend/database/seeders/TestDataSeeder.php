<?php

namespace Database\Seeders;

use App\Models\CategoriaFinanciero;
use App\Models\MetodoPago;
use App\Models\Usuario;
use Illuminate\Database\Seeder;

class TestDataSeeder extends Seeder
{
    /**
     * Carga de catálogos base requeridos para el funcionamiento del sistema American Giana.
     */
    public function run(): void
    {
        // -------------------------------------------------------------------------
        // PASO 0: Verificar usuario administrador
        // -------------------------------------------------------------------------
        $admin = Usuario::whereHas('roles', function ($q) {
            $q->where('nombre', 'ILIKE', 'administrador');
        })->first();

        if (!$admin) {
            $this->command->error('❌ No se encontró usuario administrador. Ejecute DatabaseSeeder primero.');
            return;
        }

        $this->command->info("✅ Admin encontrado: {$admin->nombre} (ID: {$admin->id_usuario})");

        // -------------------------------------------------------------------------
        // PASO 1: Métodos de Pago
        // -------------------------------------------------------------------------
        $this->command->info('📋 Creando métodos de pago...');
        $this->call(MetodoPagoSeeder::class);

        // -------------------------------------------------------------------------
        // PASO 2: Categorías Financieras predefinidas (requeridas por los Services)
        // -------------------------------------------------------------------------
        $this->command->info('💰 Creando categorías financieras...');

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Venta de Productos'],
            ['tipo' => 'ingreso', 'clasificacion' => null]
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Alquiler de Prendas'],
            ['tipo' => 'ingreso', 'clasificacion' => null]
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Reversión / Devolución de Venta'],
            ['tipo' => 'egreso', 'clasificacion' => 'corriente']
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Devoluciones y Cambios'],
            ['tipo' => 'egreso', 'clasificacion' => 'corriente']
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Depósito de Garantía (Ingreso)'],
            ['tipo' => 'ingreso', 'clasificacion' => null]
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Devolución de Garantía (Egreso)'],
            ['tipo' => 'egreso', 'clasificacion' => 'corriente']
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Recargos / Multas de Alquiler'],
            ['tipo' => 'ingreso', 'clasificacion' => null]
        );

        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Gastos de Limpieza'],
            ['tipo' => 'egreso', 'clasificacion' => 'corriente']
        );
        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Compra de Equipos'],
            ['tipo' => 'egreso', 'clasificacion' => 'no_corriente']
        );
        CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Retiro de Socios'],
            ['tipo' => 'egreso', 'clasificacion' => 'retiro_personal']
        );

        // -------------------------------------------------------------------------
        // PASO 3: Categorías principales de Inventario oficiales
        // -------------------------------------------------------------------------
        $this->command->info('🗂️ Creando categorías principales de inventario...');
        $this->call(InventarioSeeder::class);
    }
}
