<?php

namespace Tests\Feature\Auth;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use App\Mail\LoginOtpMail;
use App\Mail\VerificarCorreoMail;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\HttpFoundation\Response;

class SecurityArchitectureTest extends TestCase
{
    use DatabaseTransactions;

    private Rol $adminRol;
    private Rol $empleadoRol;

    protected function setUp(): void
    {
        parent::setUp();

        // Crear/obtener roles
        $this->adminRol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $this->empleadoRol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );
    }

    /**
     * Test de restricción por clave temporal (password_changed = false) con token Bearer.
     */
    public function test_user_with_temp_password_is_blocked_by_middleware(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Juan',
            'apellidos' => 'Perez',
            'correo' => 'juan.perez@mitienda.com',
            'contrasena' => Hash::make('TempPass123!#$'),
            'password_changed' => false,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        // Crear token temporal
        $token = $usuario->createToken('test_token')->plainTextToken;

        // Intentar consumir un recurso protegido de negocio (ej: /api/admin/productos)
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'error' => 'FORCE_PASSWORD_CHANGE'
        ]);
    }

    /**
     * Test de restricción por clave temporal (password_changed = false) autenticado por SESIÓN / COOKIE (guard web).
     * En este caso currentAccessToken() es NULL y la validación se basa en la columna persistente password_changed.
     */
    public function test_session_authenticated_user_with_temp_password_is_blocked_by_middleware(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Pedro',
            'apellidos' => 'Gomez',
            'correo' => 'pedro.session@mitienda.com',
            'contrasena' => Hash::make('TempPass123!#$'),
            'password_changed' => false,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        // Autenticar por guard 'web' (sesión stateful / cookie, sin access token)
        $response = $this->actingAs($usuario, 'web')
            ->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'error' => 'FORCE_PASSWORD_CHANGE'
        ]);
    }

    /**
     * Test CRIT-1 Fix: Token temporal de desafío 2FA (mfa-verify) es bloqueado en rutas de negocio.
     */
    public function test_user_with_mfa_challenge_token_cannot_access_business_routes(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Carlos',
            'apellidos' => 'Gomez',
            'correo' => 'carlos.mfa@mitienda.com',
            'contrasena' => Hash::make('ValidPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->adminRol->id_rol);

        // Token temporal de desafío 2FA
        $tempMfaToken = $usuario->createToken('temp_mfa_token', ['mfa-verify'])->plainTextToken;

        // Intentar consumir un recurso protegido de negocio con el token de desafío
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $tempMfaToken,
            'Accept' => 'application/json'
        ])->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'error' => 'MFA_CHALLENGE_REQUIRED'
        ]);
    }

    /**
     * Test: Usuario autenticado por sesión con estado inactivo es bloqueado por EnsureAccountIsActive.
     */
    public function test_session_authenticated_user_with_inactive_account_is_blocked(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Inactivo',
            'apellidos' => 'User',
            'correo' => 'inactivo.session@mitienda.com',
            'contrasena' => Hash::make('ValidPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::INACTIVO,
            'activo' => false
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        $response = $this->actingAs($usuario, 'web')
            ->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'message' => 'Cuenta inactiva. Contacta a un administrador.'
        ]);
    }

    /**
     * Test: Usuario autenticado por sesión web completamente activo y verificado accede a rutas de negocio.
     */
    public function test_session_authenticated_active_user_can_access_business_routes(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'AdminSession',
            'apellidos' => 'User',
            'correo' => 'admin.session@mitienda.com',
            'contrasena' => Hash::make('ValidPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->adminRol->id_rol);

        $response = $this->actingAs($usuario, 'web')
            ->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_OK);
    }

    /**
     * Test de cambio de clave temporal exitoso.
     */
    public function test_user_can_change_temp_password_with_strong_password(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Juan',
            'apellidos' => 'Perez',
            'correo' => 'juan.perez@mitienda.com',
            'contrasena' => Hash::make('TempPass123!#$'),
            'password_changed' => false,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        $token = $usuario->createToken('temp_token', ['password-change'])->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->postJson('/api/admin/auth/change-password', [
            'nueva_contrasena' => 'NuevaClaveValida2026!#$'
        ]);

        $response->assertStatus(Response::HTTP_OK);
        $this->assertTrue($usuario->fresh()->password_changed);
    }

    /**
     * Test de validación de contraseñas débiles o con datos personales.
     */
    public function test_change_password_fails_if_password_contains_personal_data_or_is_weak(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Juan',
            'apellidos' => 'Perez',
            'correo' => 'juan.perez@mitienda.com',
            'contrasena' => Hash::make('TempPass123!#$'),
            'password_changed' => false,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        $token = $usuario->createToken('temp_token', ['password-change'])->plainTextToken;

        // Falla por contener nombre
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/admin/auth/change-password', [
            'nueva_contrasena' => 'juanPerez2026!#$'
        ]);
        $response->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);

        // Falla por falta de símbolos
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/admin/auth/change-password', [
            'nueva_contrasena' => 'ClaveSinSimbolos2026'
        ]);
        $response->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);
    }

    /**
     * Test de flujo MFA con código OTP por correo al iniciar sesión.
     */
    public function test_user_requires_email_otp_mfa_challenge_on_login(): void
    {
        Mail::fake();

        $usuario = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'General',
            'correo' => 'admin@mitienda.com',
            'contrasena' => Hash::make('SecretPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->adminRol->id_rol);

        // Intentar login
        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'admin@mitienda.com',
            'contrasena' => 'SecretPass123!#$'
        ]);

        $response->assertStatus(Response::HTTP_OK);
        $response->assertJsonFragment([
            'mfa_required' => true,
            'mfa_type'     => 'email',
        ]);
        $this->assertArrayHasKey('mfa_challenge_token', $response->json());
        $this->assertArrayHasKey('correo_enmascarado', $response->json());

        // Comprobar que el correo con el código OTP fue despachado en la cola
        Mail::assertQueued(LoginOtpMail::class, function ($mail) use ($usuario) {
            return $mail->hasTo($usuario->correo);
        });
    }

    /**
     * Test de verificación de OTP recibido por correo.
     */
    public function test_user_can_verify_email_otp_and_complete_login(): void
    {
        Mail::fake();

        $usuario = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'General',
            'correo' => 'admin@mitienda.com',
            'contrasena' => Hash::make('SecretPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->adminRol->id_rol);

        // 1. Iniciar login
        $responseLogin = $this->postJson('/api/admin/auth/login', [
            'correo' => 'admin@mitienda.com',
            'contrasena' => 'SecretPass123!#$'
        ]);
        $tempToken = $responseLogin->json('mfa_challenge_token');

        // Obtener el código guardado en caché
        $cachedOtp = cache()->get('login-email-otp:' . $usuario->id_usuario);
        $this->assertNotNull($cachedOtp);
        $code = $cachedOtp['code'];

        // 2. Probar con código incorrecto
        $responseBad = $this->withHeaders([
            'Authorization' => 'Bearer ' . $tempToken,
        ])->postJson('/api/admin/auth/mfa/verify', [
            'otp_code' => '000000'
        ]);
        $responseBad->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);

        // 3. Probar con código correcto
        $responseGood = $this->withHeaders([
            'Authorization' => 'Bearer ' . $tempToken,
        ])->postJson('/api/admin/auth/mfa/verify', [
            'otp_code' => $code
        ]);
        $responseGood->assertStatus(Response::HTTP_OK);
        $this->assertArrayHasKey('access_token', $responseGood->json());
        $this->assertNull(cache()->get('login-email-otp:' . $usuario->id_usuario));
    }

    /**
     * Test de bloqueo de login para cuentas sin verificar correo.
     */
    public function test_user_cannot_login_without_email_verification(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Walter',
            'apellidos' => 'Lopez',
            'correo' => 'walter.test@gmail.com',
            'contrasena' => Hash::make('SecretPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::INACTIVO,
            'codigo_verificacion' => '123456',
            'correo_verificado_en' => null
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'walter.test@gmail.com',
            'contrasena' => 'SecretPass123!#$'
        ]);

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'success'                  => false,
            'needs_email_verification' => true,
        ]);
    }

    /**
     * Test de verificación de correo exitosa.
     */
    public function test_user_can_verify_email_with_correct_code(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Walter',
            'apellidos' => 'Lopez',
            'correo' => 'walter.test@gmail.com',
            'contrasena' => Hash::make('SecretPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::INACTIVO,
            'codigo_verificacion' => '123456',
            'correo_verificado_en' => null
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        // 1. Verificar con código incorrecto (MED-1 Fix: 422 Unprocessable Entity)
        $responseBad = $this->postJson('/api/admin/auth/verify-email', [
            'correo' => 'walter.test@gmail.com',
            'codigo' => '000000'
        ]);
        $responseBad->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);

        // 2. Verificar con código correcto
        $responseGood = $this->postJson('/api/admin/auth/verify-email', [
            'correo' => 'walter.test@gmail.com',
            'codigo' => '123456'
        ]);
        $responseGood->assertStatus(Response::HTTP_OK);
        
        $this->assertEquals(EstadoUsuario::ACTIVO, $usuario->fresh()->estado);
        $this->assertNotNull($usuario->fresh()->correo_verificado_en);
        $this->assertNull($usuario->fresh()->codigo_verificacion);
    }

    /**
     * Test de solicitud y restablecimiento de contraseña vía OTP (PERF-3).
     */
    public function test_user_can_request_password_reset_otp_and_reset_password(): void
    {
        Mail::fake();

        $usuario = Usuario::create([
            'nombre' => 'Sofia',
            'apellidos' => 'Vargas',
            'correo' => 'sofia.vargas@mitienda.com',
            'contrasena' => Hash::make('OldPassword123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        // 1. Solicitar OTP de recuperación
        $responseForgot = $this->postJson('/api/admin/auth/forgot-password', [
            'correo' => 'sofia.vargas@mitienda.com'
        ]);
        $responseForgot->assertStatus(Response::HTTP_OK);
        $responseForgot->assertJsonFragment(['success' => true]);

        Mail::assertQueued(\App\Mail\PasswordResetOtpMail::class, function ($mail) use ($usuario) {
            return $mail->hasTo($usuario->correo);
        });

        // 2. Obtener OTP de caché
        $cachedData = cache()->get('password-reset-otp:' . $usuario->id_usuario);
        $this->assertNotNull($cachedData);
        $code = $cachedData['code'];

        // 3. Restablecer contraseña con código correcto y contraseña fuerte
        $responseReset = $this->postJson('/api/admin/auth/reset-password', [
            'correo'           => 'sofia.vargas@mitienda.com',
            'codigo'           => $code,
            'nueva_contrasena' => 'TotalNewSecurePass2026!#$'
        ]);

        $responseReset->assertStatus(Response::HTTP_OK);
        $responseReset->assertJsonFragment(['success' => true]);

        // 4. Verificar que la contraseña fue actualizada y se limpió el caché
        $this->assertTrue(Hash::check('TotalNewSecurePass2026!#$', $usuario->fresh()->contrasena));
        $this->assertTrue($usuario->fresh()->password_changed);
        $this->assertNull(cache()->get('password-reset-otp:' . $usuario->id_usuario));

        // 5. Verificar que se registró en el historial de contraseñas
        $this->assertDatabaseHas('historial_passwords', [
            'id_usuario' => $usuario->id_usuario
        ]);
    }

    /**
     * Test de fallo en restablecimiento por OTP inválido o contraseña débil.
     */
    public function test_reset_password_fails_with_invalid_otp_or_weak_password(): void
    {
        $usuario = Usuario::create([
            'nombre' => 'Sofia',
            'apellidos' => 'Vargas',
            'correo' => 'sofia.vargas2@mitienda.com',
            'contrasena' => Hash::make('OldPassword123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $usuario->roles()->attach($this->empleadoRol->id_rol);

        cache()->put('password-reset-otp:' . $usuario->id_usuario, [
            'code'     => '654321',
            'attempts' => 0
        ], now()->addMinutes(15));

        // 1. Fallo con código incorrecto
        $responseBadCode = $this->postJson('/api/admin/auth/reset-password', [
            'correo'           => 'sofia.vargas2@mitienda.com',
            'codigo'           => '000000',
            'nueva_contrasena' => 'ValidPass123!#$'
        ]);
        $responseBadCode->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);

        // 2. Fallo con contraseña débil (sin números ni símbolos)
        $responseWeakPass = $this->postJson('/api/admin/auth/reset-password', [
            'correo'           => 'sofia.vargas2@mitienda.com',
            'codigo'           => '654321',
            'nueva_contrasena' => 'contrasenadebil'
        ]);
        $responseWeakPass->assertStatus(Response::HTTP_UNPROCESSABLE_ENTITY);
    }
}
