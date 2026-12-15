<?php

namespace App\Services\Auth;

use App\Enums\EstadoUsuario;
use App\Events\Security\SecurityEvent;
use App\Http\Resources\UsuarioResource;
use App\Mail\LoginOtpMail;
use App\Mail\PasswordResetOtpMail;
use App\Models\Usuario;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

class AuthService
{
    public function __construct(
        private PasswordValidationService $passwordValidationService,
        private GoogleAuthenticatorService $mfaService,
        private DispositivoConfiableService $dispositivoConfiableService,
        private HorarioTiendaService $horarioTiendaService
    ) {}

    /**
     * Procesa el inicio de sesión tradicional con credenciales.
     */
    public function login(
        string $correo,
        string $contrasena,
        string $ip,
        ?string $deviceToken = null,
        ?string $userAgent = null
    ): JsonResponse {
        $rateLimitKey = 'login-attempt:' . $correo . '|' . $ip;

        // 1. Rate Limiting (NIST / OWASP recommendation)
        if (RateLimiter::tooManyAttempts($rateLimitKey, 5)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);

            event(new SecurityEvent(
                evento: 'AUTH_LOCKED',
                actorId: null,
                afectadoId: null,
                metadatos: ['correo' => $correo, 'ip' => $ip, 'bloqueo_segundos' => $seconds]
            ));

            return response()->json([
                'success' => false,
                'message' => "Demasiados intentos de inicio de sesión. Cuenta bloqueada temporalmente. Intente de nuevo en {$seconds} segundos."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $usuario = Usuario::where('correo', $correo)->first();

        // 2. Verificar bloqueo persistido en base de datos
        if ($usuario && $usuario->bloqueado_hasta && $usuario->bloqueado_hasta->isFuture()) {
            return response()->json([
                'success' => false,
                'message' => 'Las credenciales proporcionadas son incorrectas.'
            ], Response::HTTP_UNAUTHORIZED);
        }

        // 3. Mitigar Timing Attacks (comparamos con hash dummy si el usuario no existe)
        $contrasenaValida = $usuario
            ? password_verify($contrasena, $usuario->contrasena)
            : password_verify($contrasena, '$argon2id$v=19$m=65536,t=4,p=1$dS8ydWRuRHJBRFVuODM1TA$5QdCepXqD93am67k5QpflTWhpnM87EfIkLgyzt2v73A');

        if (!$usuario || !$contrasenaValida) {
            RateLimiter::hit($rateLimitKey, 60);

            if ($usuario) {
                $usuario->increment('intentos_fallidos');
                if ($usuario->intentos_fallidos >= 5) {
                    $usuario->update([
                        'bloqueado_hasta' => now()->addMinutes(15)
                    ]);

                    event(new SecurityEvent(
                        evento: 'ACCOUNT_LOCKED',
                        actorId: null,
                        afectadoId: $usuario->id_usuario,
                        metadatos: ['correo' => $correo, 'ip' => $ip]
                    ));
                }
            }

            event(new SecurityEvent(
                evento: 'AUTH_FAILED',
                actorId: null,
                afectadoId: $usuario ? $usuario->id_usuario : null,
                metadatos: ['correo' => $correo, 'ip' => $ip]
            ));

            return response()->json([
                'success' => false,
                'message' => 'Las credenciales proporcionadas son incorrectas.'
            ], Response::HTTP_UNAUTHORIZED);
        }

        // 4. Validar estado de la cuenta
        if ($usuario->estado->value !== 'activo') {
            event(new SecurityEvent(
                evento: 'AUTH_FAILED_INACTIVE',
                actorId: null,
                afectadoId: $usuario->id_usuario,
                metadatos: ['correo' => $correo, 'ip' => $ip]
            ));

            Log::warning('Intento de inicio de sesión bloqueado por cuenta inactiva', [
                'usuario_id' => $usuario->id_usuario,
                'correo'     => $usuario->correo,
                'ip'         => $ip,
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Tu cuenta está inactiva. Contacta al administrador.'
            ], Response::HTTP_FORBIDDEN);
        }

        // 5. Validar horario de atención de tienda para personal no administrador
        $verificacionHorario = $this->horarioTiendaService->usuarioPuedeOperar($usuario);
        if (!$verificacionHorario['permitido']) {
            event(new SecurityEvent(
                evento: 'AUTH_BLOCKED_OUTSIDE_HOURS',
                actorId: null,
                afectadoId: $usuario->id_usuario,
                metadatos: ['correo' => $correo, 'ip' => $ip, 'razon' => $verificacionHorario['mensaje']]
            ));

            return response()->json([
                'success'           => false,
                'error'             => 'OUTSIDE_STORE_HOURS',
                'message'           => $verificacionHorario['mensaje'],
                'horario_permitido' => $verificacionHorario['horario'] ?? null,
            ], Response::HTTP_FORBIDDEN);
        }

        RateLimiter::clear($rateLimitKey);
        $usuario->update([
            'intentos_fallidos' => 0,
            'bloqueado_hasta'   => null
        ]);
        $usuario->tokens()->delete();

        return $this->issueSessionOrMfaChallenge(
            usuario: $usuario,
            ip: $ip,
            provider: 'local',
            deviceToken: $deviceToken,
            userAgent: $userAgent
        );
    }

    /**
     * Procesa el inicio de sesión con Google OAuth2.
     */
    public function loginWithGoogle(
        string $idToken,
        string $ip,
        ?string $deviceToken = null,
        ?string $userAgent = null
    ): JsonResponse {
        $expectedClientId = config('services.google.client_id');
        if (empty($expectedClientId)) {
            Log::critical('Google Client ID no configurado en el servidor.');
            return response()->json([
                'success' => false,
                'message' => 'El proveedor de autenticación con Google no está disponible en este momento.'
            ], Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $rateLimitKey = 'google-login-attempt:' . $ip;

        if (RateLimiter::tooManyAttempts($rateLimitKey, 5)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);

            return response()->json([
                'success' => false,
                'message' => "Demasiados intentos de inicio de sesión con Google. Intente de nuevo en {$seconds} segundos."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        try {
            $response = Http::get('https://oauth2.googleapis.com/tokeninfo', [
                'id_token' => $idToken
            ]);

            if ($response->failed()) {
                RateLimiter::hit($rateLimitKey, 60);

                return response()->json([
                    'success' => false,
                    'message' => 'El token de Google no es válido o ha expirado.'
                ], Response::HTTP_UNAUTHORIZED);
            }

            $googleUser = $response->json();
            $email = strtolower(trim($googleUser['email'] ?? ''));

            // Validar audiencia (aud / Client ID)
            $aud = $googleUser['aud'] ?? null;
            if (!hash_equals((string) $expectedClientId, (string) $aud)) {
                RateLimiter::hit($rateLimitKey, 60);

                Log::warning('Intento de login Google con Client ID (aud) no autorizado', [
                    'received_aud' => $aud,
                    'ip'           => $ip,
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'Credencial de autenticación no válida.'
                ], Response::HTTP_UNAUTHORIZED);
            }

            if (empty($email)) {
                RateLimiter::hit($rateLimitKey, 60);

                return response()->json([
                    'success' => false,
                    'message' => 'No se pudo obtener el correo del token de Google.'
                ], Response::HTTP_UNAUTHORIZED);
            }

            $verified = $googleUser['email_verified'] ?? false;
            if ($verified !== 'true' && $verified !== true && $verified !== 1 && $verified !== '1') {
                RateLimiter::hit($rateLimitKey, 60);

                return response()->json([
                    'success' => false,
                    'message' => 'El correo de Google no está verificado.'
                ], Response::HTTP_FORBIDDEN);
            }

            $usuario = Usuario::where('correo', $email)->first();

            if (!$usuario) {
                RateLimiter::hit($rateLimitKey, 60);

                return response()->json([
                    'success' => false,
                    'message' => 'Este correo no está registrado en el sistema. Contacta al administrador.'
                ], Response::HTTP_FORBIDDEN);
            }

            if ($usuario->estado->value !== 'activo') {
                event(new SecurityEvent(
                    evento: 'AUTH_FAILED_INACTIVE',
                    actorId: null,
                    afectadoId: $usuario->id_usuario,
                    metadatos: ['correo' => $email, 'ip' => $ip, 'provider' => 'google']
                ));

                return response()->json([
                    'success' => false,
                    'message' => 'Tu cuenta está inactiva. Contacta al administrador.'
                ], Response::HTTP_FORBIDDEN);
            }

            // Validar horario de atención de tienda para personal no administrador
            $verificacionHorario = $this->horarioTiendaService->usuarioPuedeOperar($usuario);
            if (!$verificacionHorario['permitido']) {
                event(new SecurityEvent(
                    evento: 'AUTH_BLOCKED_OUTSIDE_HOURS',
                    actorId: null,
                    afectadoId: $usuario->id_usuario,
                    metadatos: ['correo' => $email, 'ip' => $ip, 'provider' => 'google', 'razon' => $verificacionHorario['mensaje']]
                ));

                return response()->json([
                    'success'           => false,
                    'error'             => 'OUTSIDE_STORE_HOURS',
                    'message'           => $verificacionHorario['mensaje'],
                    'horario_permitido' => $verificacionHorario['horario'] ?? null,
                ], Response::HTTP_FORBIDDEN);
            }

            RateLimiter::clear($rateLimitKey);
            $usuario->tokens()->delete();

            // Google OAuth2 ya autenticó la identidad del usuario y la propiedad del correo en ese navegador/dispositivo.
            // Se registra o renueva el dispositivo como confiable automáticamente.
            $rawDeviceToken = $deviceToken;
            if (!$this->dispositivoConfiableService->verificarDispositivo($usuario, $deviceToken)) {
                $rawDeviceToken = $this->dispositivoConfiableService->registrarDispositivo($usuario, $userAgent, $ip);
            }

            $token = $usuario->createToken('auth_token', ['*'], now()->addHours(8))->plainTextToken;
            $usuario->update(['ultimo_acceso' => now()]);

            \Illuminate\Support\Facades\Auth::guard('web')->login($usuario);

            event(new SecurityEvent(
                evento: 'GOOGLE_LOGIN_SUCCESS',
                actorId: $usuario->id_usuario,
                afectadoId: null,
                metadatos: [
                    'ip'         => $ip,
                    'provider'   => 'google',
                    'user_agent' => $userAgent,
                ]
            ));

            $usuario->loadMissing(['roles.permisos.modulo']);

            $trustedCookie = $this->dispositivoConfiableService->crearCookieDispositivo($rawDeviceToken);
            $forgetMfaCookie = cookie()->forget('mfa_challenge_token');

            return response()->json([
                'success'        => true,
                'mfa_required'   => false,
                'trusted_device' => true,
                'access_token'   => $token,
                'token_type'     => 'Bearer',
                'expires_at'     => now()->addHours(8)->toIso8601String(),
                'usuario'        => UsuarioResource::make($usuario),
                'message'        => 'Inicio de sesión con Google exitoso. Dispositivo verificado y de confianza.'
            ])->withCookie($trustedCookie)->withCookie($forgetMfaCookie);

        } catch (\Throwable $e) {
            Log::error('Error en login de Google', [
                'error' => $e->getMessage(),
                'ip'    => $ip
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Ocurrió un error al procesar el inicio de sesión con Google.'
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Emite la sesión definitiva o impone los desafíos de cambio de clave / MFA por correo.
     */
    private function issueSessionOrMfaChallenge(
        Usuario $usuario,
        string $ip,
        string $provider = 'local',
        ?string $deviceToken = null,
        ?string $userAgent = null
    ): JsonResponse {
        // 1. Lógica de Primer Acceso (Forzar cambio de clave temporal para login local)
        if (!$usuario->password_changed && $provider === 'local') {
            Log::warning('Usuario requiere cambio de contraseña en primer acceso', [
                'usuario_id' => $usuario->id_usuario,
                'correo'     => $usuario->correo,
                'ip'         => $ip,
            ]);

            $token = $usuario->createToken('temp_password_change_token', ['password-change'], now()->addMinutes(15))->plainTextToken;

            event(new SecurityEvent(
                evento: 'AUTH_TEMP_SUCCESS',
                actorId: $usuario->id_usuario,
                afectadoId: null,
                metadatos: ['ip' => $ip, 'provider' => $provider]
            ));

            return response()->json([
                'success'          => true,
                'password_changed' => false,
                'access_token'     => $token,
                'message'          => 'Debe cambiar su contraseña antes de proceder.'
            ]);
        }

        // 2. Comprobar Dispositivo de Confianza (Trusted Device) o MFA desactivado
        if (!$usuario->mfa_enabled || $this->dispositivoConfiableService->verificarDispositivo($usuario, $deviceToken)) {
            $token = $usuario->createToken('auth_token', ['*'], now()->addHours(8))->plainTextToken;
            $usuario->update(['ultimo_acceso' => now()]);

            \Illuminate\Support\Facades\Auth::guard('web')->login($usuario);

            event(new SecurityEvent(
                evento: 'AUTH_TRUSTED_DEVICE_SUCCESS',
                actorId: $usuario->id_usuario,
                afectadoId: null,
                metadatos: [
                    'ip'         => $ip,
                    'provider'   => $provider,
                    'user_agent' => $userAgent,
                ]
            ));

            $usuario->loadMissing(['roles.permisos.modulo']);

            // Refrescar cookie de dispositivo confiable por 90 días si existe token
            $forgetMfaCookie = cookie()->forget('mfa_challenge_token');

            $response = response()->json([
                'success'        => true,
                'mfa_required'   => false,
                'trusted_device' => true,
                'access_token'   => $token,
                'token_type'     => 'Bearer',
                'expires_at'     => now()->addHours(8)->toIso8601String(),
                'usuario'        => UsuarioResource::make($usuario),
                'message'        => 'Inicio de sesión exitoso.'
            ])->withCookie($forgetMfaCookie);

            if (!empty($deviceToken)) {
                $trustedCookie = $this->dispositivoConfiableService->crearCookieDispositivo($deviceToken);
                $response->withCookie($trustedCookie);
            }

            return $response;
        }

        // 3. Doble Factor mediante Correo Electrónico (Email OTP) para dispositivos nuevos / no confiables
        $otp = $this->generarCodigoOtp();
        
        // Guardar OTP en caché por 10 minutos con contador de intentos
        cache()->put('login-email-otp:' . $usuario->id_usuario, [
            'code'     => $otp,
            'attempts' => 0,
        ], now()->addMinutes(10));

        // Enviar correo con el código OTP mediante cola en segundo plano (elimina latencia HTTP)
        try {
            Mail::to($usuario->correo)->queue(new LoginOtpMail(
                codigo: $otp,
                nombreUsuario: $usuario->nombre ?? 'Usuario',
                ip: $ip
            ));
        } catch (\Throwable $e) {
            Log::error('Error al enviar correo OTP de inicio de sesión', [
                'usuario_id' => $usuario->id_usuario,
                'correo'     => $usuario->correo,
                'error'      => $e->getMessage(),
            ]);
        }

        $token = $usuario->createToken('temp_mfa_challenge_token', ['mfa-verify'], now()->addMinutes(15))->plainTextToken;

        $eventKey = ($provider === 'google') ? 'GOOGLE_LOGIN_EMAIL_MFA_CHALLENGE' : 'AUTH_EMAIL_MFA_CHALLENGE';

        event(new SecurityEvent(
            evento: $eventKey,
            actorId: $usuario->id_usuario,
            afectadoId: null,
            metadatos: ['ip' => $ip, 'provider' => $provider]
        ));

        // Inicializar RateLimiter para el reenvío de OTP y calcular retry_after_seconds real
        $rateLimitKey = 'resend-login-otp:' . $usuario->id_usuario;
        RateLimiter::hit($rateLimitKey, 60);
        $retryAfter = RateLimiter::availableIn($rateLimitKey) ?: 60;

        $mfaCookie = cookie(
            'mfa_challenge_token',
            $token,
            15,
            '/',
            null,
            config('session.secure', null),
            true, // httpOnly
            false, // raw
            'Strict' // sameSite
        );

        return response()->json([
            'success'             => true,
            'mfa_required'        => true,
            'mfa_type'            => 'email',
            'correo_enmascarado'  => $this->maskEmail($usuario->correo),
            'mfa_challenge_token' => $token,
            'retry_after_seconds' => $retryAfter,
            'message'             => 'Hemos enviado un código de seguridad de 6 dígitos a su correo electrónico.'
        ])->withCookie($mfaCookie);
    }

    /**
     * Verifica el código MFA de 6 dígitos enviado por correo electrónico durante el login.
     */
    public function verifyMfa(
        Usuario $usuario,
        string $otpCode,
        ?string $userAgent = null,
        ?string $ip = null
    ): JsonResponse {
        $cachedData = cache()->get('login-email-otp:' . $usuario->id_usuario);

        if (!$cachedData || !isset($cachedData['code'])) {
            return response()->json([
                'success' => false,
                'message' => 'El código de verificación ha expirado o no es válido. Por favor, solicita uno nuevo.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Control de fuerza bruta sobre el código OTP (máximo 5 intentos)
        if (($cachedData['attempts'] ?? 0) >= 5) {
            cache()->forget('login-email-otp:' . $usuario->id_usuario);

            event(new SecurityEvent(
                evento: 'MFA_MAX_ATTEMPTS_EXCEEDED',
                actorId: $usuario->id_usuario,
                afectadoId: null
            ));

            return response()->json([
                'success' => false,
                'message' => 'Demasiados intentos incorrectos. El código ha sido invalidado. Solicite un nuevo código.'
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        // Comparación segura en tiempo constante
        if (!hash_equals((string) $cachedData['code'], trim($otpCode))) {
            $cachedData['attempts'] = ($cachedData['attempts'] ?? 0) + 1;
            cache()->put('login-email-otp:' . $usuario->id_usuario, $cachedData, now()->addMinutes(10));

            event(new SecurityEvent(
                evento: 'MFA_FAILED',
                actorId: $usuario->id_usuario,
                afectadoId: null
            ));

            return response()->json([
                'success' => false,
                'message' => 'El código de seguridad ingresado es incorrecto.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // OTP Válido → Limpiar caché, registrar dispositivo confiable y emitir sesión final
        cache()->forget('login-email-otp:' . $usuario->id_usuario);

        $usuario->tokens()->delete();
        $token = $usuario->createToken('auth_token', ['*'], now()->addHours(8))->plainTextToken;

        $usuario->update(['ultimo_acceso' => now()]);

        // Autenticar en guard web para despachar cookie HttpOnly en Sanctum SPA mode
        \Illuminate\Support\Facades\Auth::guard('web')->login($usuario);

        // Registrar el nuevo dispositivo de confianza
        $rawDeviceToken = $this->dispositivoConfiableService->registrarDispositivo($usuario, $userAgent, $ip);
        $trustedCookie = $this->dispositivoConfiableService->crearCookieDispositivo($rawDeviceToken);

        event(new SecurityEvent(
            evento: 'MFA_SUCCESS',
            actorId: $usuario->id_usuario,
            afectadoId: null
        ));

        $usuario->loadMissing(['roles.permisos.modulo']);

        $forgetMfaCookie = cookie()->forget('mfa_challenge_token');

        return response()->json([
            'success'        => true,
            'access_token'   => $token,
            'token_type'     => 'Bearer',
            'trusted_device' => true,
            'expires_at'     => now()->addHours(8)->toIso8601String(),
            'usuario'        => UsuarioResource::make($usuario),
        ])->withCookie($forgetMfaCookie)->withCookie($trustedCookie);
    }

    /**
     * Reenvía un nuevo código OTP al correo electrónico durante el flujo de inicio de sesión.
     */
    public function resendLoginOtp(Usuario $usuario, string $ip): JsonResponse
    {
        $rateLimitKey = 'resend-login-otp:' . $usuario->id_usuario;

        if (RateLimiter::tooManyAttempts($rateLimitKey, 1)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);
            return response()->json([
                'success'             => false,
                'retry_after_seconds' => $seconds,
                'message'             => "Por favor espere {$seconds} segundos antes de solicitar otro código."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        RateLimiter::hit($rateLimitKey, 60);
        $retryAfter = RateLimiter::availableIn($rateLimitKey) ?: 60;

        $otp = $this->generarCodigoOtp();
        
        cache()->put('login-email-otp:' . $usuario->id_usuario, [
            'code'     => $otp,
            'attempts' => 0,
        ], now()->addMinutes(10));

        try {
            Mail::to($usuario->correo)->queue(new LoginOtpMail(
                codigo: $otp,
                nombreUsuario: $usuario->nombre ?? 'Usuario',
                ip: $ip
            ));
        } catch (\Throwable $e) {
            Log::error('Error al reenviar correo OTP', [
                'usuario_id' => $usuario->id_usuario,
                'error'      => $e->getMessage()
            ]);
        }

        // Purgar tokens temporales de desafío anteriores para evitar acumulación
        $usuario->tokens()->where('name', 'temp_mfa_challenge_token')->delete();
        $token = $usuario->createToken('temp_mfa_challenge_token', ['mfa-verify'], now()->addMinutes(15))->plainTextToken;

        $mfaCookie = cookie(
            'mfa_challenge_token',
            $token,
            15,
            '/',
            null,
            config('session.secure', null),
            true, // httpOnly
            false, // raw
            'Strict' // sameSite
        );

        return response()->json([
            'success'             => true,
            'retry_after_seconds' => $retryAfter,
            'mfa_challenge_token' => $token,
            'message'             => 'Se ha enviado un nuevo código de seguridad a tu correo electrónico.',
            'correo_enmascarado'  => $this->maskEmail($usuario->correo),
        ])->withCookie($mfaCookie);
    }

    /**
     * Solicita el restablecimiento de contraseña enviando un código OTP de 6 dígitos por correo.
     */
    public function sendPasswordResetOtp(string $correo, string $ip): JsonResponse
    {
        $correoNorm = strtolower(trim($correo));
        $targetKey = 'forgot-password-target:' . $correoNorm;
        $ipKey     = 'forgot-password-ip:' . $ip;

        if (RateLimiter::tooManyAttempts($targetKey, 3) || RateLimiter::tooManyAttempts($ipKey, 10)) {
            $seconds = max(RateLimiter::availableIn($targetKey), RateLimiter::availableIn($ipKey));
            return response()->json([
                'success' => false,
                'message' => "Demasiadas solicitudes. Por favor espere {$seconds} segundos antes de intentar nuevamente."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        RateLimiter::hit($targetKey, 900); // 15 minutos por cuenta objetivo
        RateLimiter::hit($ipKey, 3600);    // 1 hora por IP de origen

        $usuario = Usuario::where('correo', $correoNorm)->first();

        // Si el usuario existe y está activo, generar y enviar código
        if ($usuario && $usuario->estado->value === 'activo') {
            $otp = $this->generarCodigoOtp();

            cache()->put('password-reset-otp:' . $usuario->id_usuario, [
                'code'     => $otp,
                'attempts' => 0,
            ], now()->addMinutes(15));

            try {
                Mail::to($usuario->correo)->queue(new PasswordResetOtpMail(
                    codigo: $otp,
                    nombreUsuario: $usuario->nombre ?? 'Usuario',
                    ip: $ip
                ));
            } catch (\Throwable $e) {
                Log::error('Error al enviar correo de recuperación de contraseña', [
                    'usuario_id' => $usuario->id_usuario,
                    'error'      => $e->getMessage(),
                ]);
            }

            event(new SecurityEvent(
                evento: 'PASSWORD_RESET_REQUESTED',
                actorId: null,
                afectadoId: $usuario->id_usuario,
                metadatos: ['correo' => $correoNorm, 'ip' => $ip]
            ));
        }

        // Respuesta genérica consistente (previene enumeración de usuarios)
        return response()->json([
            'success'            => true,
            'message'            => 'Si el correo electrónico se encuentra registrado, recibirás un código de 6 dígitos para restablecer tu contraseña.',
            'correo_enmascarado' => $usuario ? $this->maskEmail($usuario->correo) : $this->maskEmail($correoNorm),
        ]);
    }

    /**
     * Restablece la contraseña utilizando el código OTP recibido por correo.
     */
    public function resetPasswordWithOtp(string $correo, string $codigo, string $nuevaContrasena, string $ip): JsonResponse
    {
        $correoNorm = strtolower(trim($correo));
        $rateLimitKey = 'reset-password-attempt:' . $correoNorm . '|' . $ip;

        if (RateLimiter::tooManyAttempts($rateLimitKey, 5)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);
            return response()->json([
                'success' => false,
                'message' => "Demasiados intentos. Intente de nuevo en {$seconds} segundos."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $usuario = Usuario::where('correo', $correoNorm)->first();

        if (!$usuario) {
            RateLimiter::hit($rateLimitKey, 60);
            return response()->json([
                'success' => false,
                'message' => 'El código de recuperación es incorrecto o ha expirado.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $cachedData = cache()->get('password-reset-otp:' . $usuario->id_usuario);

        if (!$cachedData || !isset($cachedData['code'])) {
            return response()->json([
                'success' => false,
                'message' => 'El código de recuperación ha expirado o no es válido. Por favor, solicita uno nuevo.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Control de fuerza bruta
        if (($cachedData['attempts'] ?? 0) >= 5) {
            cache()->forget('password-reset-otp:' . $usuario->id_usuario);

            return response()->json([
                'success' => false,
                'message' => 'Demasiados intentos incorrectos. El código ha sido invalidado. Solicite un nuevo código.'
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        // Comparación segura
        if (!hash_equals((string) $cachedData['code'], trim($codigo))) {
            $cachedData['attempts'] = ($cachedData['attempts'] ?? 0) + 1;
            cache()->put('password-reset-otp:' . $usuario->id_usuario, $cachedData, now()->addMinutes(15));
            RateLimiter::hit($rateLimitKey, 60);

            return response()->json([
                'success' => false,
                'message' => 'El código de recuperación ingresado es incorrecto.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Validar fortaleza y políticas de contraseña
        try {
            $this->passwordValidationService->validate($usuario, $nuevaContrasena);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Calcular hash criptográfico CPU-intensivo (Argon2id) antes de abrir la transacción de BD
        $nuevoHash = Hash::make($nuevaContrasena);

        // Aplicar cambio de contraseña en transacción segura y atómica (duración < 3ms)
        DB::transaction(function () use ($usuario, $nuevoHash, $ip) {
            $usuario->contrasena = $nuevoHash;
            $usuario->password_changed = true;
            $usuario->intentos_fallidos = 0;
            $usuario->bloqueado_hasta = null;
            $usuario->save();

            DB::table('historial_passwords')->insert([
                'id_usuario'    => $usuario->id_usuario,
                'password_hash' => $nuevoHash,
                'creado_en'     => now()
            ]);

            $usuario->tokens()->delete();

            event(new SecurityEvent(
                evento: 'PASSWORD_RESET_SUCCESS',
                actorId: null,
                afectadoId: $usuario->id_usuario,
                metadatos: ['ip' => $ip]
            ));
        });

        cache()->forget('password-reset-otp:' . $usuario->id_usuario);
        RateLimiter::clear($rateLimitKey);

        return response()->json([
            'success' => true,
            'message' => 'Contraseña restablecida exitosamente. Ya puedes iniciar sesión con tu nueva contraseña.'
        ]);
    }

    /**
     * Ya no se requiere verificación manual de correo (las cuentas se activan directamente).
     */
    public function verifyEmail(string $correo, string $codigo, string $ip): JsonResponse
    {
        $usuario = Usuario::where('correo', $correo)->first();
        if ($usuario) {
            $usuario->correo_verificado_en = now();
            $usuario->codigo_verificacion = null;
            $usuario->estado = EstadoUsuario::ACTIVO;
            $usuario->save();
        }

        return response()->json([
            'success' => true,
            'message' => 'La cuenta ya se encuentra verificada y activa.'
        ], Response::HTTP_OK);
    }

    /**
     * Ya no se requiere reenvío de código de activación.
     */
    public function resendVerificationEmail(string $correo, string $ip): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'La verificación por correo ya no es requerida en el sistema.'
        ], Response::HTTP_OK);
    }

    /**
     * Procesa el cambio de contraseña forzado o regular.
     */
    public function changePassword(
        Usuario $usuario,
        string $nuevaContrasena,
        ?string $contrasenaActual = null,
        ?int $currentTokenId = null,
        ?string $ip = null,
        ?string $deviceToken = null
    ): JsonResponse {
        // a) Rate Limiting (5 intentos erróneos en ventana de 15 minutos)
        $rateLimitKey = 'change-password:' . $usuario->id_usuario;

        if (RateLimiter::tooManyAttempts($rateLimitKey, 5)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);
            $minutes = ceil($seconds / 60);

            return response()->json([
                'success'             => false,
                'retry_after_seconds' => $seconds,
                'message'             => "Demasiados intentos. Intenta de nuevo en {$minutes} minutos."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        // b) Si el usuario ya cambió su contraseña en primer acceso, validar contraseña actual
        if ($usuario->password_changed) {
            if (empty($contrasenaActual) || !Hash::check($contrasenaActual, $usuario->contrasena)) {
                RateLimiter::hit($rateLimitKey, 900); // 15 minutos

                return response()->json([
                    'success' => false,
                    'message' => 'La contraseña actual es incorrecta.',
                    'errors'  => [
                        'contrasena_actual' => ['La contraseña actual es incorrecta.']
                    ]
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        // c) Validar que la nueva contraseña sea diferente a la actual
        if (Hash::check($nuevaContrasena, $usuario->contrasena)) {
            return response()->json([
                'success' => false,
                'message' => 'La nueva contraseña debe ser distinta a la actual.',
                'errors'  => [
                    'nueva_contrasena' => ['La nueva contraseña debe ser distinta a la actual.']
                ]
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // d) Validar políticas y complejidad de contraseñas
        try {
            $this->passwordValidationService->validate($usuario, $nuevaContrasena);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // e) Calcular hash criptográfico (Argon2id) y aplicar cambio en transacción segura
        $nuevoHash = Hash::make($nuevaContrasena);

        DB::transaction(function () use ($usuario, $nuevoHash, $currentTokenId, $ip, $deviceToken) {
            $usuario->contrasena = $nuevoHash;
            $usuario->password_changed = true;
            $usuario->save();

            DB::table('historial_passwords')->insert([
                'id_usuario'    => $usuario->id_usuario,
                'password_hash' => $nuevoHash,
                'creado_en'     => now()
            ]);

            // Revocar tokens anteriores de cualquier sesión o estado efímero
            $usuario->tokens()->delete();

            // Revocar los demás dispositivos de confianza de otras sesiones
            $this->dispositivoConfiableService->revocarOtrosDispositivos($usuario, $deviceToken);

            event(new SecurityEvent(
                evento: 'PASSWORD_CHANGED',
                actorId: $usuario->id_usuario,
                afectadoId: null,
                metadatos: ['ip' => $ip]
            ));
        });

        // Limpiar el RateLimiter tras un cambio de contraseña exitoso
        RateLimiter::clear($rateLimitKey);

        // Generar un nuevo token con capacidades plenas para acceso inmediato sin requerir nuevo login
        $token = $usuario->createToken('admin-session')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Contraseña actualizada con éxito.',
            'token'   => $token,
            'usuario' => UsuarioResource::make($usuario->load('roles.permisos.modulo')),
        ]);
    }

    /**
     * Restablece la contraseña de un Administrador mediante la Clave Maestra de Emergencia
     * sin depender de servicios SMTP ni 2FA por correo.
     */
    public function recoverWithMasterKey(
        string $correo,
        string $claveMaestra,
        string $nuevaContrasena,
        ?string $ip = null
    ): JsonResponse {
        $rateLimitKey = 'recover-master:' . ($ip ?? 'global');
        if (RateLimiter::tooManyAttempts($rateLimitKey, 5)) {
            $seconds = RateLimiter::availableIn($rateLimitKey);
            $minutes = ceil($seconds / 60);

            return response()->json([
                'success' => false,
                'message' => "Demasiados intentos fallidos. Intente de nuevo en {$minutes} minutos."
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $masterKeyConfig = config('auth.master_recovery_key', 'GiannaAdminRecovery2026#Secure');
        if (!hash_equals($masterKeyConfig, $claveMaestra)) {
            RateLimiter::hit($rateLimitKey, 900);

            return response()->json([
                'success' => false,
                'message' => 'La clave maestra de recuperación es incorrecta.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $usuario = Usuario::where('correo', $correo)->first();
        if (!$usuario || !$usuario->esAdministrador()) {
            RateLimiter::hit($rateLimitKey, 900);

            return response()->json([
                'success' => false,
                'message' => 'Usuario no encontrado o no tiene privilegios de administrador para recuperación maestra.'
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Validar complejidad de contraseña
        try {
            $this->passwordValidationService->validate($usuario, $nuevaContrasena);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $nuevoHash = Hash::make($nuevaContrasena);

        DB::transaction(function () use ($usuario, $nuevoHash, $ip) {
            $usuario->contrasena = $nuevoHash;
            $usuario->password_changed = true;
            $usuario->mfa_enabled = false;
            $usuario->google2fa_secret = null;
            $usuario->bloqueado_hasta = null;
            $usuario->intentos_fallidos = 0;
            $usuario->save();

            DB::table('historial_passwords')->insert([
                'id_usuario'    => $usuario->id_usuario,
                'password_hash' => $nuevoHash,
                'creado_en'     => now()
            ]);

            $usuario->tokens()->delete();

            event(new SecurityEvent(
                evento: 'PASSWORD_RESET_MASTER_KEY',
                actorId: $usuario->id_usuario,
                afectadoId: $usuario->id_usuario,
                metadatos: ['ip' => $ip, 'correo' => $usuario->correo]
            ));
        });

        RateLimiter::clear($rateLimitKey);

        $token = $usuario->createToken('admin-session')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Contraseña restablecida exitosamente. Ingresando al panel...',
            'token'   => $token,
            'usuario' => UsuarioResource::make($usuario->load('roles.permisos.modulo')),
        ]);
    }

    /**
     * Genera un código OTP de 6 dígitos numéricos criptográficamente seguro y de alta entropía.
     * - Rango 100000..999999 (sin ceros a la izquierda).
     * - Rechaza patrones de 3 o más dígitos idénticos consecutivos (ej. 111170, 222456).
     * - Rechaza secuencias ascendentes o descendentes de 4 o más dígitos (ej. 123456, 654321, 222222).
     * - Límite de 10 reintentos internos.
     */
    public function generarCodigoOtp(): string
    {
        $maxAttempts = 10;
        $codigo = '';

        for ($i = 0; $i < $maxAttempts; $i++) {
            $candidate = (string) random_int(100000, 999999);

            // 1. Descartar si tiene 3 o más dígitos idénticos consecutivos (ej. 111170, 222456, 999012)
            if (preg_match('/(.)\1{2,}/', $candidate)) {
                continue;
            }

            // 2. Descartar secuencias ascendentes o descendentes de 4 o más dígitos (ej. 123456, 654321)
            if ($this->esSecuenciaConsecutiva($candidate, 4)) {
                continue;
            }

            $codigo = $candidate;
            break;
        }

        // Fallback seguro si se agotan los reintentos
        if (empty($codigo)) {
            $codigo = (string) random_int(100000, 999999);
        }

        return $codigo;
    }

    /**
     * Determina si la cadena contiene una secuencia numérica ascendente o descendente de longitud dada.
     */
    public function esSecuenciaConsecutiva(string $cadena, int $longitudMinima = 4): bool
    {
        $len = strlen($cadena);
        if ($len < $longitudMinima) {
            return false;
        }

        for ($i = 0; $i <= $len - $longitudMinima; $i++) {
            $esAsc = true;
            $esDesc = true;
            for ($j = 0; $j < $longitudMinima - 1; $j++) {
                $curr = (int) $cadena[$i + $j];
                $next = (int) $cadena[$i + $j + 1];
                if ($next !== $curr + 1) {
                    $esAsc = false;
                }
                if ($next !== $curr - 1) {
                    $esDesc = false;
                }
            }
            if ($esAsc || $esDesc) {
                return true;
            }
        }

        return false;
    }

    /**
     * Enmascara una dirección de correo para privacidad (ej. j***z@dominio.com).
     */
    public function maskEmail(string $email): string
    {
        $parts = explode('@', $email);
        if (count($parts) !== 2) {
            return $email;
        }

        $name = $parts[0];
        $domain = $parts[1];

        $len = strlen($name);
        if ($len <= 2) {
            $maskedName = substr($name, 0, 1) . '*';
        } else {
            $maskedName = substr($name, 0, 1) . str_repeat('*', min($len - 2, 4)) . substr($name, -1);
        }

        return $maskedName . '@' . $domain;
    }

    /**
     * Métodos heredados/compatibilidad de Google 2FA (mantenidos para migraciones o desactivaciones limpias)
     */
    public function registerMfa(Usuario $usuario): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'La autenticación de doble factor se realiza automáticamente mediante correo electrónico.'
        ]);
    }

    public function confirmMfaRegistration(Usuario $usuario, string $otpCode): JsonResponse
    {
        return $this->verifyMfa($usuario, $otpCode);
    }

    public function disableMfa(Usuario $usuario, string $otpCode, string $contrasena): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'La verificación por correo es un requisito de seguridad del sistema.'
        ], Response::HTTP_UNPROCESSABLE_ENTITY);
    }
}
