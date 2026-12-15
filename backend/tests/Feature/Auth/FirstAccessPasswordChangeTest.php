<?php

namespace Tests\Feature\Auth;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

class FirstAccessPasswordChangeTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private string $tempToken;
    private string $tempPassword = 'InitialTempPass123!';
    private string $newPassword  = 'PermanentPass456!';

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Santiago',
            'apellidos'            => 'Vargas',
            'correo'               => 'santiago.first@boutique.com',
            'contrasena'           => Hash::make($this->tempPassword),
            'password_changed'     => false,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        // Token efímero de primer acceso emitido tras validar credenciales iniciales
        $this->tempToken = $this->usuario->createToken('temp_password_change_token', ['password-change'])->plainTextToken;
    }

    /**
     * Verifica que en primer acceso (password_changed = false) no se exija contraseña actual y se complete el cambio.
     */
    public function test_first_access_user_can_change_password_without_providing_current_password(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->tempToken)
            ->postJson('/api/admin/auth/change-password', [
                'nueva_contrasena' => $this->newPassword,
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ]);

        $this->usuario->refresh();

        $this->assertTrue($this->usuario->password_changed);
        $this->assertTrue(Hash::check($this->newPassword, $this->usuario->contrasena));
    }
}
