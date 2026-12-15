<?php

namespace Database\Seeders;

use App\Models\MetodoPago;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class MetodoPagoSeeder extends Seeder
{
    /**
     * Seeder oficial de Métodos de Pago para American Giana.
     *
     * Métodos oficiales requeridos por la UI:
     *  - Efectivo
     *  - Yape / Plin
     *  - Tarjeta
     *  - Transferencia
     */
    public function run(): void
    {
        // 1. Actualizar registros existentes para mantener la integridad referencial
        // "Pago Móvil" -> "Yape / Plin"
        DB::table('metodo_pago')
            ->where('nombre', 'Pago Móvil')
            ->update(['nombre' => 'Yape / Plin', 'activo' => true]);

        // "Tarjeta Débito" -> "Tarjeta"
        DB::table('metodo_pago')
            ->where('nombre', 'Tarjeta Débito')
            ->update(['nombre' => 'Tarjeta', 'activo' => true]);

        // Si existía "Tarjeta Crédito", podemos desactivarla o mantenerla
        DB::table('metodo_pago')
            ->where('nombre', 'Tarjeta Crédito')
            ->update(['activo' => false]);

        // 2. Garantizar que los 4 métodos principales existan y estén activos
        $metodosOficiales = [
            'Efectivo',
            'Yape / Plin',
            'Tarjeta',
            'Transferencia',
        ];

        foreach ($metodosOficiales as $nombre) {
            MetodoPago::updateOrCreate(
                ['nombre' => $nombre],
                ['activo' => true]
            );
        }
    }
}
