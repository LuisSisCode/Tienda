<?php

namespace Tests\Feature\Auth;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Models\DispositivoConfiable;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class TrustedDeviceLoginTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Usuario $otroUsuario;
    private string $password = 'SecurePass123!@#';

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        $this->usuario = Usuario::create([
            'nombre'               => 'Ana',
            'apellidos'            => 'García',
            'correo'               => 'ana.trusted@boutique.com',
            'contrasena'           => Hash::make($this->password),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        $this->otroUsuario = Usuario::create([
            'nombre'               => 'Carlos',
            'apellidos'            => 'Pérez',
            'correo'               => 'carlos.other@boutique.com',
            'contrasena'           => Hash::make($this->password),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $this->otroUsuario->roles()->attach($rol->id_rol);
    }

    /**
     * 1. Primer login desde un dispositivo nuevo (sin cookie) exige OTP y no entrega cookie de confianza.
     */
    public function test_login_from_new_device_requires_otp(): void
    {
        $response = $this->postJson('/api/admin/auth/login', [
            'correo'     => $this->usuario->correo,
            'contrasena' => $this->password,
        ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'      => true,
                'mfa_required' => true,
                'mfa_type'     => 'email',
            ]);

        $response->assertCookie('mfa_challenge_token');
        $response->assertCookieMissing('trusted_device_token');
    }

    /**
     * 2. Tras verificar el OTP correctamente, se crea el registro de dispositivo de confianza y se emite la cookie.
     */
    public function test_verifying_otp_registers_trusted_device_and_sets_cookie(): void
    {
        // Iniciar login para generar OTP en caché
        $loginRes = $this->postJson('/api/admin/auth/login', [
            'correo'     => $this->usuario->correo,
            'contrasena' => $this->password,
        ]);

        $cachedOtp = cache()->get('login-email-otp:' . $this->usuario->id_usuario);
        $this->assertNotNull($cachedOtp);
        $otpCode = $cachedOtp['code'];

        $tempToken = $loginRes->json('mfa_challenge_token');

        // Verificar el OTP con el token de desafío
        $verifyRes = $this->withHeader('Authorization', 'Bearer ' . $tempToken)
            ->withServerVariables(['HTTP_USER_AGENT' => 'Mozilla/5.0 TestBrowser'])
            ->postJson('/api/admin/auth/mfa/verify', [
                'otp_code' => $otpCode,
            ]);

        $verifyRes->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'        => true,
                'trusted_device' => true,
            ])
            ->assertCookie('trusted_device_token');

        // Verificar en la BD que existe el dispositivo de confianza
        $this->assertDatabaseHas('dispositivos_confiables', [
            'id_usuario' => $this->usuario->id_usuario,
            'user_agent' => 'Mozilla/5.0 TestBrowser',
            'revoked_at' => null,
        ]);
    }

    /**
     * 3. Un login subsecuente con la cookie de confianza válida entra DIRECTAMENTE sin pedir OTP.
     */
    public function test_subsequent_login_with_valid_trusted_cookie_skips_otp_and_enters_directly(): void
    {
        $rawToken = Str::random(64);
        $device = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $rawToken),
            'user_agent'        => 'Mozilla/5.0 TestBrowser',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now()->subDays(5),
            'revoked_at'        => null,
        ]);

        // Simular petición con cookie trusted_device_token
        $response = $this->withHeaders(['Cookie' => "trusted_device_token={$rawToken}"])
            ->postJson('/api/admin/auth/login', [
                'correo'     => $this->usuario->correo,
                'contrasena' => $this->password,
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'        => true,
                'mfa_required'   => false,
                'trusted_device' => true,
            ])
            ->assertJsonStructure([
                'access_token',
                'usuario',
            ]);

        // Validar que no se despachó ningún correo OTP
        Mail::assertNothingSent();

        // Validar que last_used_at se actualizó
        $device->refresh();
        $this->assertTrue($device->last_used_at->greaterThan(now()->subMinute()));
    }

    /**
     * 4. Al hacer logout regular, se preserva el dispositivo de confianza por 90 días.
     * El próximo login en ese navegador entra directo sin exigir OTP.
     */
    public function test_regular_logout_preserves_trusted_device_and_next_login_bypasses_otp(): void
    {
        $rawToken = Str::random(64);
        $device = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $rawToken),
            'user_agent'        => 'Mozilla/5.0 TestBrowser',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        $authToken = $this->usuario->createToken('session_token')->plainTextToken;

        // Logout regular
        $logoutRes = $this->withHeader('Authorization', 'Bearer ' . $authToken)
            ->postJson('/api/admin/auth/logout');

        $logoutRes->assertStatus(Response::HTTP_OK);

        // El registro de confianza del dispositivo debe seguir activo
        $device->refresh();
        $this->assertNull($device->revoked_at);

        // El siguiente login con esa misma cookie de dispositivo entra directamente sin OTP
        $nextLoginRes = $this->withHeader('Cookie', "trusted_device_token={$rawToken}")
            ->postJson('/api/admin/auth/login', [
                'correo'     => $this->usuario->correo,
                'contrasena' => $this->password,
            ]);

        $nextLoginRes->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'        => true,
                'mfa_required'   => false,
                'trusted_device' => true,
            ]);
    }

    /**
     * 4b. Al revocar explícitamente el dispositivo desde el Perfil, el próximo login exige OTP.
     */
    public function test_explicit_profile_revocation_requires_otp_on_next_login(): void
    {
        $rawToken = Str::random(64);
        $device = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $rawToken),
            'user_agent'        => 'Mozilla/5.0 TestBrowser',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        $authToken = $this->usuario->createToken('session_token')->plainTextToken;

        // Revocar explícitamente desde perfil
        $revokeRes = $this->withHeader('Authorization', 'Bearer ' . $authToken)
            ->withHeader('Cookie', "trusted_device_token={$rawToken}")
            ->deleteJson("/api/admin/perfil/dispositivos-confiables/{$device->id_dispositivo}");

        $revokeRes->assertStatus(Response::HTTP_OK);

        $device->refresh();
        $this->assertNotNull($device->revoked_at);

        // El siguiente login ahora sí exige OTP
        $nextLoginRes = $this->withHeader('Cookie', "trusted_device_token={$rawToken}")
            ->postJson('/api/admin/auth/login', [
                'correo'     => $this->usuario->correo,
                'contrasena' => $this->password,
            ]);

        $nextLoginRes->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'      => true,
                'mfa_required' => true,
            ]);
    }

    /**
     * 5. Un login con cookie alterada/falsificada exige OTP como dispositivo nuevo.
     */
    public function test_login_with_forged_cookie_requires_otp(): void
    {
        $forgedToken = Str::random(64);

        $response = $this->withHeader('Cookie', "trusted_device_token={$forgedToken}")
            ->postJson('/api/admin/auth/login', [
                'correo'     => $this->usuario->correo,
                'contrasena' => $this->password,
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'      => true,
                'mfa_required' => true,
            ]);
    }

    /**
     * 6. Dispositivo de confianza inactivo por más de 90 días expira y exige OTP.
     */
    public function test_device_older_than_90_days_is_treated_as_expired_and_requires_otp(): void
    {
        $rawToken = Str::random(64);
        $device = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $rawToken),
            'user_agent'        => 'Mozilla/5.0 AncientBrowser',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now()->subDays(95),
            'revoked_at'        => null,
        ]);

        $response = $this->withHeader('Cookie', "trusted_device_token={$rawToken}")
            ->postJson('/api/admin/auth/login', [
                'correo'     => $this->usuario->correo,
                'contrasena' => $this->password,
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'      => true,
                'mfa_required' => true,
            ]);

        $device->refresh();
        $this->assertNotNull($device->revoked_at);
    }

    /**
     * 7. El usuario puede listar sus dispositivos de confianza y el sistema detecta cuál es el actual.
     */
    public function test_user_can_list_own_trusted_devices_and_identifies_current(): void
    {
        $tokenActual = Str::random(64);
        $tokenOtro = Str::random(64);

        $deviceActual = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $tokenActual),
            'user_agent'        => 'Chrome en Windows',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        $deviceOtro = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $tokenOtro),
            'user_agent'        => 'Safari en iPhone',
            'ip_registro'       => '192.168.1.50',
            'last_used_at'      => now()->subDays(2),
            'revoked_at'        => null,
        ]);

        $authToken = $this->usuario->createToken('session_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $authToken)
            ->withHeader('Cookie', "trusted_device_token={$tokenActual}")
            ->getJson('/api/admin/perfil/dispositivos-confiables');

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonCount(2, 'data');

        $items = $response->json('data');
        $this->assertTrue($items[0]['es_actual'] || $items[1]['es_actual']);
    }

    /**
     * 8. El usuario puede revocar sus propios dispositivos y no puede revocar los de otros usuarios.
     */
    public function test_user_can_revoke_own_device_but_cannot_revoke_other_user_device(): void
    {
        $myDevice = DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', Str::random(64)),
            'user_agent'        => 'My Laptop',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        $otherDevice = DispositivoConfiable::create([
            'id_usuario'        => $this->otroUsuario->id_usuario,
            'device_token_hash' => hash('sha256', Str::random(64)),
            'user_agent'        => 'Other Person Laptop',
            'ip_registro'       => '10.0.0.5',
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        $authToken = $this->usuario->createToken('session_token')->plainTextToken;

        // Intentar revocar dispositivo de otro usuario -> 404 No Encontrado / No autorizado
        $unauthorizedRes = $this->withHeader('Authorization', 'Bearer ' . $authToken)
            ->deleteJson("/api/admin/perfil/dispositivos-confiables/{$otherDevice->id_dispositivo}");

        $unauthorizedRes->assertStatus(Response::HTTP_NOT_FOUND);
        $otherDevice->refresh();
        $this->assertNull($otherDevice->revoked_at);

        // Revocar mi propio dispositivo -> 200 OK
        $authorizedRes = $this->withHeader('Authorization', 'Bearer ' . $authToken)
            ->deleteJson("/api/admin/perfil/dispositivos-confiables/{$myDevice->id_dispositivo}");

        $authorizedRes->assertStatus(Response::HTTP_OK);
        $myDevice->refresh();
        $this->assertNotNull($myDevice->revoked_at);
    }

    /**
     * 9. Google Login con cookie de confianza válida entra directamente sin pedir OTP (HIGH-1).
     */
    public function test_google_login_with_valid_trusted_cookie_skips_otp_and_enters_directly(): void
    {
        config(['services.google.client_id' => 'test-google-client-id.apps.googleusercontent.com']);

        $rawToken = Str::random(64);
        DispositivoConfiable::create([
            'id_usuario'        => $this->usuario->id_usuario,
            'device_token_hash' => hash('sha256', $rawToken),
            'user_agent'        => 'Mozilla/5.0 GoogleBrowser',
            'ip_registro'       => '127.0.0.1',
            'last_used_at'      => now()->subDays(2),
            'revoked_at'        => null,
        ]);

        \Illuminate\Support\Facades\Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => \Illuminate\Support\Facades\Http::response([
                'email'          => $this->usuario->correo,
                'aud'            => 'test-google-client-id.apps.googleusercontent.com',
                'email_verified' => 'true',
            ], 200),
        ]);

        $response = $this->withHeader('Cookie', "trusted_device_token={$rawToken}")
            ->postJson('/api/admin/auth/google-login', [
                'id_token' => 'valid-mocked-google-id-token',
            ]);

        $response->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success'        => true,
                'mfa_required'   => false,
                'trusted_device' => true,
            ])
            ->assertJsonStructure(['access_token', 'usuario']);

        Mail::assertNothingSent();
    }

    /**
     * 10. Sanctum rechaza tokens en query string (?token=) y exige Authorization Bearer o Cookie (MED-1 / CWE-598).
     */
    public function test_sanctum_rejects_query_string_token(): void
    {
        $authToken = $this->usuario->createToken('session_token')->plainTextToken;

        // Petición intentando autenticarse con query string ?token=...
        $response = $this->getJson("/api/admin/auth/me?token={$authToken}");

        $response->assertStatus(Response::HTTP_UNAUTHORIZED);
    }

    /**
     * 11. Rate Limiting de recuperación de contraseña protege el correo objetivo contra múltiples IPs (MED-2).
     */
    public function test_forgot_password_rate_limiting_protects_target_email_across_ips(): void
    {
        // 3 peticiones desde diferentes IPs hacia el mismo correo
        for ($i = 1; $i <= 3; $i++) {
            $res = $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.{$i}"])
                ->postJson('/api/admin/auth/forgot-password', [
                    'correo' => $this->usuario->correo,
                ]);
            $res->assertStatus(Response::HTTP_OK);
        }

        // La 4ta petición desde una IP totalmente distinta debe ser bloqueada por exceder límite de cuenta objetivo
        $blockedRes = $this->withServerVariables(['REMOTE_ADDR' => '192.168.100.99'])
            ->postJson('/api/admin/auth/forgot-password', [
                'correo' => $this->usuario->correo,
            ]);

        $blockedRes->assertStatus(Response::HTTP_TOO_MANY_REQUESTS)
            ->assertJson([
                'success' => false,
            ]);
    }

    /**
     * 12. Reenvío de OTP purga tokens de desafío huérfanos anteriores y emite uno nuevo (LOW-1).
     */
    public function test_resending_login_otp_regenerates_challenge_token_without_orphaned_tokens(): void
    {
        // Login inicial
        $loginRes = $this->postJson('/api/admin/auth/login', [
            'correo'     => $this->usuario->correo,
            'contrasena' => $this->password,
        ]);
        $firstChallengeToken = $loginRes->json('mfa_challenge_token');

        // Avanzar el tiempo más allá del cooldown de 60 segundos
        $this->travel(61)->seconds();

        // Reenviar OTP usando el token temporal
        $resendRes = $this->withHeader('Authorization', 'Bearer ' . $firstChallengeToken)
            ->postJson('/api/admin/auth/mfa/resend-otp');

        $resendRes->assertStatus(Response::HTTP_OK)
            ->assertJson([
                'success' => true,
            ]);

        // Debe haber exactamente 1 token de desafío temporal activo para este usuario (no acumulados)
        $this->assertEquals(
            1,
            $this->usuario->tokens()->where('name', 'temp_mfa_challenge_token')->count()
        );
    }
}
