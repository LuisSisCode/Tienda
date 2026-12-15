<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('colores', function (Blueprint $table) {
            $table->increments('id_color');
            $table->string('nombre', 50)->unique();
            $table->string('codigo_hex', 7)->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // Seed common clothing colors with HEX codes
        $colores = [
            ['nombre' => 'Negro', 'codigo_hex' => '#000000'],
            ['nombre' => 'Blanco', 'codigo_hex' => '#FFFFFF'],
            ['nombre' => 'Rojo', 'codigo_hex' => '#E31E24'],
            ['nombre' => 'Azul Marino', 'codigo_hex' => '#002060'],
            ['nombre' => 'Azul Francia', 'codigo_hex' => '#0070C0'],
            ['nombre' => 'Amarillo', 'codigo_hex' => '#FFC000'],
            ['nombre' => 'Verde Esmeralda', 'codigo_hex' => '#008F39'],
            ['nombre' => 'Verde Oliva', 'codigo_hex' => '#556B2F'],
            ['nombre' => 'Verde Menta', 'codigo_hex' => '#98FF98'],
            ['nombre' => 'Rosa Pastel', 'codigo_hex' => '#FFC0CB'],
            ['nombre' => 'Fucsia', 'codigo_hex' => '#FF00FF'],
            ['nombre' => 'Gris Oscuro', 'codigo_hex' => '#595959'],
            ['nombre' => 'Gris Claro', 'codigo_hex' => '#D9D9D9'],
            ['nombre' => 'Beige', 'codigo_hex' => '#F5F5DC'],
            ['nombre' => 'Nude', 'codigo_hex' => '#E3C1B4'],
            ['nombre' => 'Dorado', 'codigo_hex' => '#D4AF37'],
            ['nombre' => 'Plateado', 'codigo_hex' => '#C0C0C0'],
            ['nombre' => 'Café / Marrón', 'codigo_hex' => '#4A2711'],
            ['nombre' => 'Lila / Violeta', 'codigo_hex' => '#C8A2C8'],
            ['nombre' => 'Coral', 'codigo_hex' => '#FF7F50'],
            ['nombre' => 'Turquesa', 'codigo_hex' => '#40E0D0'],
            ['nombre' => 'Celeste', 'codigo_hex' => '#87CEEB'],
            ['nombre' => 'Naranja', 'codigo_hex' => '#FF6600'],
            ['nombre' => 'Vino / Burdeos', 'codigo_hex' => '#800020'],
            ['nombre' => 'Champán', 'codigo_hex' => '#F7E7CE'],
            ['nombre' => 'Transparente', 'codigo_hex' => null]
        ];

        foreach ($colores as $c) {
            DB::table('colores')->insert(array_merge($c, ['creado_en' => now()]));
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('colores');
    }
};
