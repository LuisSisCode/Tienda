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

class ChangePasswordWrongCurrentTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private string $token;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Roberto',
            'apellidos'            => 'Perez',
            'correo'               => 'roberto.test@boutique.com',
            'contrasena'           => Hash::make('CurrentPassword123!'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        $this->token = $this->usuario->createToken('auth_token', ['*'])->plainTextToken;

        RateLimiter::clear('change-password:' . $this->usuario->id_usuario);
    }

    /**
     * Verifica que ingresar una contraseña actual incorrecta retorne 422 y mantenga la sesión activa.
     */
    public function test_wrong_current_password_returns_422_and_preserves_session(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->token)
            ->postJson('/api/admin/auth/change-password', [
                'contrasena_actual' => 'WrongPassword999!',
                'nueva_contrasena'  => 'NewSecurePassword123!',
            ]);

        $response->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY)
            ->assertJson([
                'success' => false,
                'message' => 'La contraseña actual es incorrecta.',
                'errors'  => [
                    'contrasena_actual' => ['La contraseña actual es incorrecta.']
                ]
            ]);

        // Verificar que el usuario sigue autenticado con su token actual
        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $this->token)
            ->getJson('/api/admin/auth/me');

        $meResponse->assertStatus(Response::HTTP_OK)
            ->assertJsonPath('usuario.correo', 'roberto.test@boutique.com');
    }

    /**
     * Verifica que tras 5 intentos fallidos consecutivos de contraseña actual, el 6to intento retorne 429.
     */
    public function test_too_many_failed_attempts_triggers_rate_limit_429(): void
    {
        // 5 intentos fallidos consecutivos
        for ($i = 1; $i <= 5; $i++) {
            $response = $this->withHeader('Authorization', 'Bearer ' . $this->token)
                ->postJson('/api/admin/auth/change-password', [
                    'contrasena_actual' => "WrongAttempt{$i}123!",
                    'nueva_contrasena'  => 'NewSecurePassword123!',
                ]);

            $response->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // 6to intento debe ser bloqueado por Rate Limiting con 429
        $sixthResponse = $this->withHeader('Authorization', 'Bearer ' . $this->token)
            ->postJson('/api/admin/auth/change-password', [
                'contrasena_actual' => 'CurrentPassword123!',
                'nueva_contrasena'  => 'NewSecurePassword123!',
            ]);

        $sixthResponse->assertStatus(Response::HTTP_TOO_MANY_REQUESTS)
            ->assertJson([
                'success' => false,
            ])
            ->assertJsonStructure([
                'retry_after_seconds',
                'message',
            ]);
    }
}
