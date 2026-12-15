<?php

namespace Tests\Feature\Auth;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

class ChangePasswordSamePasswordTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private string $token;
    private string $initialPassword = 'SamePassword123!';

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Elena',
            'apellidos'            => 'Rojas',
            'correo'               => 'elena.test@boutique.com',
            'contrasena'           => Hash::make($this->initialPassword),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        $this->token = $this->usuario->createToken('auth_token', ['*'])->plainTextToken;

        RateLimiter::clear('change-password:' . $this->usuario->id_usuario);
    }

    /**
     * Verifica que si la nueva contraseña es igual a la actual, retorne 422 y no altere la BD.
     */
    public function test_new_password_matching_current_returns_422_and_does_not_modify_db(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->token)
            ->postJson('/api/admin/auth/change-password', [
                'contrasena_actual' => $this->initialPassword,
                'nueva_contrasena'  => $this->initialPassword,
            ]);

        $response->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY)
            ->assertJson([
                'success' => false,
                'message' => 'La nueva contraseña debe ser distinta a la actual.',
                'errors'  => [
                    'nueva_contrasena' => ['La nueva contraseña debe ser distinta a la actual.']
                ]
            ]);

        $this->usuario->refresh();

        // Verificar que la contraseña sigue siendo la inicial
        $this->assertTrue(Hash::check($this->initialPassword, $this->usuario->contrasena));
    }
}
