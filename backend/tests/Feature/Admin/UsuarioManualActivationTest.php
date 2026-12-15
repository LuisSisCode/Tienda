<?php

namespace Tests\Feature\Admin;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

class UsuarioManualActivationTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $admin;
    private Usuario $encargadoInactivo;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $encargadoRol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        $moduloUsuarios = Modulo::firstOrCreate(
            ['nombre' => 'Usuarios'],
            ['descripcion' => 'Módulo de Usuarios']
        );

        PermisoRolModulo::firstOrCreate(
            [
                'id_rol'    => $adminRol->id_rol,
                'id_modulo' => $moduloUsuarios->id_modulo,
            ],
            [
                'puede_ver'      => true,
                'puede_crear'    => true,
                'puede_editar'   => true,
                'puede_eliminar' => true,
            ]
        );

        $this->admin = Usuario::create([
            'nombre'               => 'Admin',
            'apellidos'            => 'Principal',
            'correo'               => 'admin.test@boutique.com',
            'contrasena'           => Hash::make('AdminPass123!'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->admin->roles()->attach($adminRol->id_rol);

        $this->encargadoInactivo = Usuario::create([
            'nombre'               => 'Encargado',
            'apellidos'            => 'Tienda',
            'correo'               => 'encargado.inactivo@boutique.com',
            'contrasena'           => Hash::make('Encargado123!'),
            'password_changed'     => false,
            'estado'               => EstadoUsuario::INACTIVO,
            'correo_verificado_en' => null,
            'codigo_verificacion'  => '987654',
        ]);
        $this->encargadoInactivo->roles()->attach($encargadoRol->id_rol);
    }

    /**
     * Verifica que un Administrador pueda activar y verificar manualmente a un usuario inactivo.
     */
    public function test_admin_can_manually_activate_inactive_user(): void
    {
        $response = $this->actingAs($this->admin)
            ->postJson("/api/admin/usuarios/{$this->encargadoInactivo->id_usuario}/activar-manual");

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
                'message' => 'Usuario y correo activados exitosamente.',
            ])
            ->assertJsonPath('data.estado', 'activo');

        $this->encargadoInactivo->refresh();

        $this->assertSame(EstadoUsuario::ACTIVO, $this->encargadoInactivo->estado);
        $this->assertNotNull($this->encargadoInactivo->correo_verificado_en);
        $this->assertNull($this->encargadoInactivo->codigo_verificacion);
    }

    /**
     * Verifica que un usuario no administrador no tenga acceso al endpoint de activación manual.
     */
    public function test_non_admin_cannot_manually_activate_user(): void
    {
        $response = $this->actingAs($this->encargadoInactivo)
            ->postJson("/api/admin/usuarios/{$this->encargadoInactivo->id_usuario}/activar-manual");

        $response->assertStatus(Response::HTTP_FORBIDDEN);
    }
}
