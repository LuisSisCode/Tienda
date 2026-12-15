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
        $admin = DB::table('usuarios')->where('id_usuario', 1)->first();
        $userId = $admin ? $admin->id_usuario : null;

        $configs = [
            [
                'clave' => 'hora_apertura',
                'valor' => '09:00',
                'descripcion' => 'Hora de apertura de la tienda física (HH:mm)',
            ],
            [
                'clave' => 'hora_cierre',
                'valor' => '20:00',
                'descripcion' => 'Hora de cierre de la tienda física (HH:mm)',
            ],
            [
                'clave' => 'atiende_sabado',
                'valor' => 'true',
                'descripcion' => 'Indica si la tienda física atiende los días sábados (true/false)',
            ],
            [
                'clave' => 'atiende_domingo',
                'valor' => 'false',
                'descripcion' => 'Indica si la tienda física atiende los días domingos (true/false)',
            ],
            [
                'clave' => 'dias_atencion',
                'valor' => 'lunes,martes,miercoles,jueves,viernes,sabado',
                'descripcion' => 'Días de la semana en que atiende la tienda física',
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
        DB::table('configuracion')->whereIn('clave', [
            'hora_apertura',
            'hora_cierre',
            'atiende_sabado',
            'atiende_domingo',
            'dias_atencion',
        ])->delete();
    }
};
