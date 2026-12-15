<?php

namespace Database\Seeders;

use App\Models\Inventario;
use Illuminate\Database\Seeder;

class InventarioSeeder extends Seeder
{
    /**
     * Categorías principales de inventario oficiales del sistema American Giana.
     */
    public function run(): void
    {
        $categorias = [
            'Fajas',
            'Ropa Colombiana',
            'Ropa Brasilera',
            'Lencería y Brasiers',
            'Calzados Brasileros',
            'Carteras',
            'Vestidos',
        ];

        foreach ($categorias as $nombre) {
            Inventario::firstOrCreate(
                ['nombre' => $nombre],
                ['activo' => true]
            );
        }
    }
}
