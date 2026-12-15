<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $adminExists = \Illuminate\Support\Facades\DB::table('usuarios')->where('id_usuario', 1)->exists();
        $userId = $adminExists ? 1 : null;

        $configs = [
            [
                'clave' => 'direccion',
                'valor' => 'Av. 24 de Junio, C/ Cochabamba, esq. Ficus',
                'descripcion' => 'Dirección física de la tienda boutique',
            ],
            [
                'clave' => 'ciudad',
                'valor' => 'Santa Cruz de la Sierra',
                'descripcion' => 'Ciudad y región de ubicación de la tienda',
            ],
            [
                'clave' => 'telefono',
                'valor' => '+591 750-12345',
                'descripcion' => 'Teléfono celular / WhatsApp de contacto de la boutique',
            ],
            [
                'clave' => 'web',
                'valor' => 'americangianna.com',
                'descripcion' => 'Sitio web oficial de la tienda',
            ],
        ];

        foreach ($configs as $config) {
            \Illuminate\Support\Facades\DB::table('configuracion')->updateOrInsert(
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
        // Se preservan los datos de configuración en producción
    }
};
