<?php

namespace Database\Seeders;

use App\Models\Color;
use Illuminate\Database\Seeder;

class ColorSeeder extends Seeder
{
    /**
     * Seeder completo de colores para prendas de vestir, vestidos, carteras, lencería y calzados.
     */
    public function run(): void
    {
        $colores = [
            // Básicos y Neutros
            ['nombre' => 'Negro', 'codigo_hex' => '#000000'],
            ['nombre' => 'Blanco', 'codigo_hex' => '#FFFFFF'],
            ['nombre' => 'Blanco Marfil', 'codigo_hex' => '#FDFBF7'],
            ['nombre' => 'Hueso', 'codigo_hex' => '#F5F5DC'],
            ['nombre' => 'Beige', 'codigo_hex' => '#E8D8C8'],
            ['nombre' => 'Nude', 'codigo_hex' => '#E3C2B0'],
            ['nombre' => 'Arena', 'codigo_hex' => '#E0D5C1'],
            ['nombre' => 'Camel', 'codigo_hex' => '#C19A6B'],
            ['nombre' => 'Café / Marrón', 'codigo_hex' => '#5C4033'],
            ['nombre' => 'Chocolate', 'codigo_hex' => '#3D2314'],
            ['nombre' => 'Gris Claro', 'codigo_hex' => '#D3D3D3'],
            ['nombre' => 'Gris Oscuro', 'codigo_hex' => '#555555'],
            ['nombre' => 'Gris Melange', 'codigo_hex' => '#A9A9A9'],
            ['nombre' => 'Plomo', 'codigo_hex' => '#708090'],

            // Rojos y Rosados
            ['nombre' => 'Rojo', 'codigo_hex' => '#E31E24'],
            ['nombre' => 'Rojo Pasión', 'codigo_hex' => '#FF0000'],
            ['nombre' => 'Vino / Burdeos', 'codigo_hex' => '#800020'],
            ['nombre' => 'Guindo', 'codigo_hex' => '#58111A'],
            ['nombre' => 'Caramelo', 'codigo_hex' => '#AF6E4D'],
            ['nombre' => 'Rosa', 'codigo_hex' => '#FFC0CB'],
            ['nombre' => 'Rosa Pastel', 'codigo_hex' => '#FFD1DC'],
            ['nombre' => 'Palo Rosa', 'codigo_hex' => '#D8A7B1'],
            ['nombre' => 'Fucsia', 'codigo_hex' => '#FF007F'],
            ['nombre' => 'Magenta', 'codigo_hex' => '#FF00FF'],
            ['nombre' => 'Coral', 'codigo_hex' => '#FF7F50'],
            ['nombre' => 'Salmón', 'codigo_hex' => '#FA8072'],

            // Azules y Celestes
            ['nombre' => 'Azul Marino', 'codigo_hex' => '#000080'],
            ['nombre' => 'Azul Noche', 'codigo_hex' => '#191970'],
            ['nombre' => 'Azul Francia', 'codigo_hex' => '#0055A5'],
            ['nombre' => 'Azul Rey', 'codigo_hex' => '#4169E1'],
            ['nombre' => 'Azul Denim', 'codigo_hex' => '#1560BD'],
            ['nombre' => 'Celeste', 'codigo_hex' => '#87CEEB'],
            ['nombre' => 'Celeste Cielo', 'codigo_hex' => '#00BFFF'],
            ['nombre' => 'Turquesa', 'codigo_hex' => '#40E0D0'],

            // Verdes
            ['nombre' => 'Verde Esmeralda', 'codigo_hex' => '#50C878'],
            ['nombre' => 'Verde Oliva', 'codigo_hex' => '#808000'],
            ['nombre' => 'Verde Menta', 'codigo_hex' => '#98FF98'],
            ['nombre' => 'Verde Militar', 'codigo_hex' => '#4B5320'],
            ['nombre' => 'Verde Botella', 'codigo_hex' => '#006A4E'],
            ['nombre' => 'Verde Limón', 'codigo_hex' => '#32CD32'],
            ['nombre' => 'Jade', 'codigo_hex' => '#00A86B'],

            // Amarillos, Naranjas y Dorados
            ['nombre' => 'Amarillo', 'codigo_hex' => '#FFFF00'],
            ['nombre' => 'Amarillo Pastel', 'codigo_hex' => '#FFFFA7'],
            ['nombre' => 'Mostaza', 'codigo_hex' => '#FFDB58'],
            ['nombre' => 'Naranja', 'codigo_hex' => '#FFA500'],
            ['nombre' => 'Dorado', 'codigo_hex' => '#FFD700'],
            ['nombre' => 'Bronce', 'codigo_hex' => '#CD7F32'],

            // Lilas y Morados
            ['nombre' => 'Lila / Violeta', 'codigo_hex' => '#C8A2C8'],
            ['nombre' => 'Lila Pastel', 'codigo_hex' => '#E6E6FA'],
            ['nombre' => 'Morado', 'codigo_hex' => '#800080'],
            ['nombre' => 'Púrpura', 'codigo_hex' => '#6A0DAD'],
            ['nombre' => 'Uva', 'codigo_hex' => '#6B2D5C'],
            ['nombre' => 'Lavanda', 'codigo_hex' => '#E6E6FA'],

            // Metálicos y Especiales
            ['nombre' => 'Plateado', 'codigo_hex' => '#C0C0C0'],
            ['nombre' => 'Champán', 'codigo_hex' => '#F7E7CE'],
            ['nombre' => 'Cobre', 'codigo_hex' => '#B87333'],
            ['nombre' => 'Transparente', 'codigo_hex' => '#E8F4F8'],
            ['nombre' => 'Neón Naranja', 'codigo_hex' => '#FF5F1F'],
            ['nombre' => 'Neón Verde', 'codigo_hex' => '#39FF14'],
            ['nombre' => 'Neón Rosa', 'codigo_hex' => '#FF10F0'],
            ['nombre' => 'Multicolor / Estampado', 'codigo_hex' => '#E31E24'],
        ];

        foreach ($colores as $item) {
            Color::firstOrCreate(
                ['nombre' => $item['nombre']],
                ['codigo_hex' => $item['codigo_hex']]
            );
        }
    }
}
