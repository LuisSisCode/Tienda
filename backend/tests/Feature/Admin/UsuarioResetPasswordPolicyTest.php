<?php

namespace Tests\Feature\Admin;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

class UsuarioResetPasswordPolicyTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $admin;
    private Usuario $encargado;
    private Usuario $target;
    private string $adminToken;
    private string $encargadoToken;

    protected function setUp(): void
    {
        parent::setUp();

        $rolAdmin = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $rolEncargado = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        $this->admin = Usuario::create([
            'nombre'               => 'Admin',
            'apellidos'            => 'Principal',
            'correo'               => 'admin.policy@boutique.com',
            'contrasena'           => Hash::make('AdminPass123!@#'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->admin->roles()->attach($rolAdmin->id_rol);
        $this->adminToken = $this->admin->createToken('admin_token', ['*'])->plainTextToken;

        $this->encargado = Usuario::create([
            'nombre'               => 'Encargado',
            'apellidos'            => 'Turno',
            'correo'               => 'encargado.policy@boutique.com',
            'contrasena'           => Hash::make('EncargadoPass123!@#'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->encargado->roles()->attach($rolEncargado->id_rol);
        $this->encargadoToken = $this->encargado->createToken('encargado_token', ['*'])->plainTextToken;

        $this->target = Usuario::create([
            'nombre'               => 'Empleado',
            'apellidos'            => 'Mostrador',
            'correo'               => 'empleado.target@boutique.com',
            'contrasena'           => Hash::make('TargetOldPass123!@#'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->target->roles()->attach($rolEncargado->id_rol);
    }

    /**
     * Verifica que un usuario NO administrador reciba 403 al intentar resetear contraseñas vía Policy.
     */
    public function test_non_admin_user_is_forbidden_from_resetting_passwords(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->encargadoToken)
            ->postJson("/api/admin/usuarios/{$this->target->id_usuario}/reset-password");

        $response->assertStatus(Response::HTTP_FORBIDDEN);

        // Validar que la contraseña y el flag del usuario objetivo no fueron modificados
        $this->target->refresh();
        $this->assertTrue($this->target->password_changed);
    }

    /**
     * Verifica que un Administrador NO pueda auto-resetear su propia contraseña a través de este endpoint,
     * forzándolo a utilizar el flujo normal de changePassword() con validación de clave actual.
     */
    public function test_admin_user_is_forbidden_from_resetting_own_password(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->adminToken)
            ->postJson("/api/admin/usuarios/{$this->admin->id_usuario}/reset-password");

        $response->assertStatus(Response::HTTP_FORBIDDEN);

        $this->admin->refresh();
        $this->assertTrue($this->admin->password_changed);
    }

    /**
     * Verifica que un Administrador autorizado pueda resetear la contraseña de OTRO usuario vía Policy.
     */
    public function test_admin_user_can_successfully_reset_other_user_password(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->adminToken)
            ->postJson("/api/admin/usuarios/{$this->target->id_usuario}/reset-password");

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'data' => [
                    'correo',
                    'password_temporal',
                ]
            ]);

        $this->target->refresh();

        // Tras el reseteo administrativo, el usuario debe tener password_changed = false
        $this->assertFalse($this->target->password_changed);
    }
}
