<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoUsuario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ConfiguracionAccessTest extends TestCase
{
    use DatabaseTransactions;

    public function test_user_with_configuracion_permission_can_access_and_list_configuraciones(): void
    {
        $rol = Rol::create(['nombre' => 'Gerente ' . rand(1000, 9999)]);
        $modulo = Modulo::where('nombre', 'Configuracion')->orWhere('nombre', 'Configuración')->first();
        if (!$modulo) {
            $modulo = Modulo::create(['nombre' => 'Configuración']);
        }

        PermisoRolModulo::create([
            'id_rol' => $rol->id_rol,
            'id_modulo' => $modulo->id_modulo,
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => false,
        ]);

        $user = Usuario::create([
            'nombre' => 'Gerente',
            'apellidos' => 'Prueba',
            'correo' => 'gerente_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $user->roles()->attach($rol->id_rol);

        Sanctum::actingAs($user);

        $response = $this->getJson('/api/admin/configuraciones');
        $response->assertStatus(200);
        $response->assertJsonStructure(['data']);
    }

    public function test_admin_user_can_access_and_update_configuraciones(): void
    {
        $rolAdmin = Rol::firstOrCreate(['nombre' => 'Administrador']);

        $admin = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'User',
            'correo' => 'admin_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $admin->roles()->attach($rolAdmin->id_rol);

        Sanctum::actingAs($admin);

        $response = $this->getJson('/api/admin/configuraciones');
        $response->assertStatus(200);

        // Actualizar una clave existente o nueva
        $updateRes = $this->putJson('/api/admin/configuraciones/ciudad', [
            'valor' => 'Cochabamba',
        ]);
        $updateRes->assertStatus(200);
        $updateRes->assertJsonPath('data.valor', 'Cochabamba');

        // Comprobar que el servicio devuelve el nuevo valor desde caché
        $service = app(\App\Services\ConfiguracionService::class);
        $this->assertEquals('Cochabamba', $service->get('ciudad'));
    }

    public function test_configuracion_service_caches_and_invalidates_atomically(): void
    {
        $service = app(\App\Services\ConfiguracionService::class);

        $versionInicial = \App\Services\ConfiguracionService::getCacheVersion();

        // 1. Guardar o actualizar
        $service->actualizarConfiguracion('telefono_test', '+591 70000000', null);

        // 2. La versión de caché debió incrementarse
        $versionNueva = \App\Services\ConfiguracionService::getCacheVersion();
        $this->assertGreaterThan($versionInicial, $versionNueva);

        // 3. Recuperar valor vía helper get()
        $valor = $service->get('telefono_test');
        $this->assertEquals('+591 70000000', $valor);
    }
}
