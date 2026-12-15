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

class ChangePasswordSuccessTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private string $currentToken;
    private string $otherToken;
    private string $oldPassword = 'OldPassword123!';
    private string $newPassword = 'BrandNewPassword456!';

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Fernando',
            'apellidos'            => 'Morales',
            'correo'               => 'fernando.test@boutique.com',
            'contrasena'           => Hash::make($this->oldPassword),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        // Sesión actual y sesión en otro dispositivo
        $this->currentToken = $this->usuario->createToken('current_session', ['*'])->plainTextToken;
        $this->otherToken   = $this->usuario->createToken('other_device_session', ['*'])->plainTextToken;

        RateLimiter::clear('change-password:' . $this->usuario->id_usuario);
    }

    /**
     * Verifica que un cambio de contraseña exitoso actualice la BD, revoque otras sesiones y preserve la actual.
     */
    public function test_successful_password_change_updates_db_and_revokes_other_sessions(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer ' . $this->currentToken)
            ->postJson('/api/admin/auth/change-password', [
                'contrasena_actual' => $this->oldPassword,
                'nueva_contrasena'  => $this->newPassword,
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ]);

        $this->usuario->refresh();

        // 1. La nueva contraseña está activa en la BD
        $this->assertTrue(Hash::check($this->newPassword, $this->usuario->contrasena));
        $this->assertFalse(Hash::check($this->oldPassword, $this->usuario->contrasena));

        // 2. La sesión actual sigue funcionando correctamente
        \Illuminate\Support\Facades\Auth::forgetGuards();
        $currentSessionResponse = $this->withHeader('Authorization', 'Bearer ' . $this->currentToken)
            ->getJson('/api/admin/auth/me');
        $currentSessionResponse->assertStatus(Response::HTTP_OK)
            ->assertJsonPath('usuario.correo', 'fernando.test@boutique.com');

        // 3. La otra sesión fue revocada en BD y no tiene acceso (401)
        $otherTokenId = (int) explode('|', $this->otherToken)[0];
        $currentTokenId = (int) explode('|', $this->currentToken)[0];

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $otherTokenId]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $currentTokenId]);

        \Illuminate\Support\Facades\Auth::forgetGuards();
        $otherSessionResponse = $this->withHeader('Authorization', 'Bearer ' . $this->otherToken)
            ->getJson('/api/admin/auth/me');
        $otherSessionResponse->assertStatus(Response::HTTP_UNAUTHORIZED);

        // 4. RateLimiter está limpio
        $this->assertFalse(RateLimiter::tooManyAttempts('change-password:' . $this->usuario->id_usuario, 5));
    }
}
