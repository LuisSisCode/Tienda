<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Crear el rol Administrador si no existe
        $adminRol = \App\Models\Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador con acceso total']
        );

        // Crear el rol Encargado si no existe
        $encargadoRol = \App\Models\Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        // Crear módulos base si no existen y asignar permisos explícitos
        $modulosNombres = ['Ventas', 'Alquileres', 'Inventario', 'Clientes', 'Finanzas', 'Usuarios', 'Configuración', 'Compras'];
        foreach ($modulosNombres as $nombreModulo) {
            $mod = \App\Models\Modulo::firstOrCreate(['nombre' => $nombreModulo]);

            $esSensible = in_array($nombreModulo, ['Finanzas', 'Usuarios', 'Configuración'], true);

            // Permisos para Administrador
            \App\Models\PermisoRolModulo::firstOrCreate(
                ['id_rol' => $adminRol->id_rol, 'id_modulo' => $mod->id_modulo],
                [
                    'puede_ver'      => true,
                    'puede_crear'    => true,
                    'puede_editar'   => true,
                    'puede_eliminar' => true,
                    'puede_revertir' => true,
                ]
            );

            // Permisos para Encargado
            \App\Models\PermisoRolModulo::updateOrCreate(
                ['id_rol' => $encargadoRol->id_rol, 'id_modulo' => $mod->id_modulo],
                [
                    'puede_ver'      => true,
                    'puede_crear'    => !$esSensible,
                    'puede_editar'   => !$esSensible,
                    'puede_eliminar' => false,
                    'puede_revertir' => $nombreModulo === 'Ventas',
                ]
            );
        }

        // 2. Crear el usuario Administrador si no existe
        $adminUser = \App\Models\Usuario::firstOrCreate(
            ['correo' => 'admin@admin.com'],
            [
                'nombre'           => 'Admin',
                'apellidos'        => 'Giana',
                'contrasena'       => \Illuminate\Support\Facades\Hash::make('AdminPass123!'),
                'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
                'password_changed' => true,
                'mfa_enabled'      => false,
            ]
        );

        // 3. Crear el usuario Encargado si no existe
        $encargadoUser = \App\Models\Usuario::firstOrCreate(
            ['correo' => 'encargado@boutique.com'],
            [
                'nombre'           => 'Sonia',
                'apellidos'        => 'Villalba',
                'contrasena'       => \Illuminate\Support\Facades\Hash::make('EncargadoPass123!'),
                'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
                'password_changed' => true,
                'mfa_enabled'      => false,
            ]
        );

        if (!$encargadoUser->roles()->where('nombre', 'Encargado')->exists()) {
            $encargadoUser->roles()->attach($encargadoRol->id_rol);
        }

        // 4. Crear configuraciones base si no existen
        $configuracionesBase = [
            [
                'clave' => 'instagram',
                'valor' => 'https://www.instagram.com/american_giana/',
                'descripcion' => 'Enlace a la cuenta de Instagram de la tienda',
            ],
            [
                'clave' => 'youtube',
                'valor' => 'https://youtube.com/@americangiana',
                'descripcion' => 'Enlace al canal de YouTube de la tienda',
            ],
            [
                'clave' => 'tiktok',
                'valor' => 'https://www.tiktok.com/@american.giana',
                'descripcion' => 'Enlace a la cuenta de TikTok de la tienda',
            ],
            [
                'clave' => 'direccion',
                'valor' => 'Calle de los Almendros 247, Colonia San Miguel, 44160 Guadalajara, Jalisco',
                'descripcion' => 'Dirección física de la tienda',
            ],
            [
                'clave' => 'telefono',
                'valor' => '+51904055982',
                'descripcion' => 'Teléfono de contacto de la tienda',
            ],
            [
                'clave' => 'email',
                'valor' => 'contacto@americangiana.com',
                'descripcion' => 'Correo electrónico de contacto de la tienda',
            ],
            [
                'clave' => 'horario_atencion',
                'valor' => 'Lunes a Domingo de 7:00 am a 6:45 pm',
                'descripcion' => 'Horario de atención al público',
            ],
            [
                'clave' => 'coordenadas',
                'valor' => null,
                'descripcion' => 'Coordenadas geográficas (latitud,longitud) para el mapa de ubicación',
            ],
        ];

        foreach ($configuracionesBase as $config) {
            \App\Models\Configuracion::firstOrCreate(
                ['clave' => $config['clave']],
                [
                    'valor' => $config['valor'],
                    'descripcion' => $config['descripcion'],
                    'id_usuario' => $adminUser->id_usuario,
                ]
            );
        }

        // 5. Crear las 7 categorías principales de inventario oficiales
        $this->call(InventarioSeeder::class);

        // 6. Categorías financieras y catálogo adicional de pruebas
        $this->call(TestDataSeeder::class);
    }
}