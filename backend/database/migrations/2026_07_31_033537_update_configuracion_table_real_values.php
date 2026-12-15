<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $adminExists = DB::table('usuarios')->where('id_usuario', 1)->exists();
        $userId = $adminExists ? 1 : null;

        $configs = [
            [
                'clave' => 'direccion',
                'valor' => 'B/24 de Junio, C/Calama',
                'descripcion' => 'Dirección física de la tienda',
            ],
            [
                'clave' => 'telefono',
                'valor' => '+591 78328419',
                'descripcion' => 'Teléfono de contacto de la tienda',
            ],
            [
                'clave' => 'horario_atencion',
                'valor' => 'Lunes a Domingo de 7:00 a 23:00',
                'descripcion' => 'Horario de atención al público',
            ],
            [
                'clave' => 'instagram',
                'valor' => 'https://www.instagram.com/american_gianna',
                'descripcion' => 'Enlace a la cuenta de Instagram de la tienda',
            ],
            [
                'clave' => 'facebook',
                'valor' => 'https://www.facebook.com/AmericanGianna',
                'descripcion' => 'Página de Facebook de la tienda',
            ],
            [
                'clave' => 'tiktok',
                'valor' => 'https://www.tiktok.com/@american.gianna.o',
                'descripcion' => 'Enlace a la cuenta de TikTok de la tienda',
            ],
        ];

        foreach ($configs as $config) {
            DB::table('configuracion')->updateOrInsert(
                ['clave' => $config['clave']],
                [
                    'valor' => $config['valor'],
                    'descripcion' => $config['descripcion'],
                    'id_usuario' => $userId,
                    'actualizado_en' => now(),
                ]
            );
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Se dejan los datos reales en producción. No tiene sentido revertir a datos ficticios de prueba.
    }
};
