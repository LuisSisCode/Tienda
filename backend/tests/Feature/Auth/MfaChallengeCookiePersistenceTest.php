<?php

namespace Tests\Feature\Auth;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use App\Mail\LoginOtpMail;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

class MfaChallengeCookiePersistenceTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Carlos',
            'apellidos'            => 'Gomez',
            'correo'               => 'carlos.gomez@boutique.com',
            'contrasena'           => Hash::make('SecretPassword123!'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
            'codigo_verificacion'  => null,
        ]);
        $this->usuario->roles()->attach($rol->id_rol);
    }

    /**
     * Verifica que al iniciar sesión se retorne la cookie mfa_challenge_token y retry_after_seconds.
     */
    public function test_login_issues_mfa_challenge_with_httponly_cookie_and_cooldown(): void
    {
        $response = $this->postJson('/api/admin/auth/login', [
            'correo'     => 'carlos.gomez@boutique.com',
            'contrasena' => 'SecretPassword123!',
        ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'      => true,
                'mfa_required' => true,
                'mfa_type'     => 'email',
            ])
            ->assertJsonStructure([
                'retry_after_seconds',
                'mfa_challenge_token',
                'correo_enmascarado',
            ])
            ->assertCookie('mfa_challenge_token');

        $this->assertNotEmpty($response->json('retry_after_seconds'));
    }

    /**
     * Simula recarga de página (F5) donde solo se envía la cookie mfa_challenge_token sin header Authorization.
     * Verifica que el reenvío de OTP funcione autenticado vía cookie.
     */
    public function test_resend_otp_works_with_mfa_challenge_cookie_after_f5_reload(): void
    {
        $token = $this->usuario->createToken('temp_mfa_challenge_token', ['mfa-verify'])->plainTextToken;

        // Limpiar rate limiter previo para permitir el reenvío
        RateLimiter::clear('resend-login-otp:' . $this->usuario->id_usuario);

        // Petición a resend-otp sin header Authorization, simulando cookie enviada por el navegador
        $response = $this->withServerVariables(['HTTP_COOKIE' => 'mfa_challenge_token=' . $token])
            ->postJson('/api/admin/auth/mfa/resend-otp');

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'retry_after_seconds',
                'correo_enmascarado',
                'message',
            ]);

        Mail::assertQueued(LoginOtpMail::class);
    }

    /**
     * Verifica que reintentos inmediatos devuelvan HTTP 429 con retry_after_seconds.
     */
    public function test_resend_otp_is_rate_limited(): void
    {
        $token = $this->usuario->createToken('temp_mfa_challenge_token', ['mfa-verify'])->plainTextToken;

        // Registrar intento previo en RateLimiter
        RateLimiter::hit('resend-login-otp:' . $this->usuario->id_usuario, 60);

        // Petición inmediata sin limpiar rate limiter
        $response = $this->withServerVariables(['HTTP_COOKIE' => 'mfa_challenge_token=' . $token])
            ->postJson('/api/admin/auth/mfa/resend-otp');

        $response->assertStatus(Response::HTTP_TOO_MANY_REQUESTS)
            ->assertJson([
                'success' => false,
            ])
            ->assertJsonStructure([
                'retry_after_seconds',
                'message',
            ]);

        $this->assertGreaterThan(0, $response->json('retry_after_seconds'));
    }

    /**
     * Verifica que la verificación de MFA elimine la cookie de desafío y emita la sesión final.
     */
    public function test_verify_mfa_clears_challenge_cookie_and_authenticates(): void
    {
        $token = $this->usuario->createToken('temp_mfa_challenge_token', ['mfa-verify'])->plainTextToken;

        cache()->put('login-email-otp:' . $this->usuario->id_usuario, [
            'code'     => '582914',
            'attempts' => 0,
        ], now()->addMinutes(10));

        $response = $this->withServerVariables(['HTTP_COOKIE' => 'mfa_challenge_token=' . $token])
            ->postJson('/api/admin/auth/mfa/verify', [
                'otp_code' => '582914',
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'access_token',
                'usuario',
            ])
            ->assertCookieExpired('mfa_challenge_token');
    }
}
