<?php

namespace App\Http\Controllers\Admin\Auth;

use App\Events\Security\SecurityEvent;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ChangePasswordRequest;
use App\Http\Requests\Auth\GoogleLoginRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\VerifyEmailRequest;
use App\Http\Requests\Auth\VerifyMfaRequest;
use App\Http\Resources\UsuarioResource;
use App\Services\Auth\AuthService;
use App\Services\Auth\DispositivoConfiableService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthController extends Controller
{
    public function __construct(
        private AuthService $authService,
        private DispositivoConfiableService $dispositivoConfiableService
    ) {}

    public function login(LoginRequest $request): JsonResponse
    {
        return $this->authService->login(
            correo: $request->getCorreo(),
            contrasena: $request->getContrasena(),
            ip: $request->ip(),
            deviceToken: $this->dispositivoConfiableService->extraerTokenCookie($request),
            userAgent: $request->userAgent()
        );
    }

    public function loginWithGoogle(GoogleLoginRequest $request): JsonResponse
    {
        return $this->authService->loginWithGoogle(
            idToken: $request->input('id_token'),
            ip: $request->ip(),
            deviceToken: $this->dispositivoConfiableService->extraerTokenCookie($request),
            userAgent: $request->userAgent()
        );
    }

    public function verifyEmail(VerifyEmailRequest $request): JsonResponse
    {
        return $this->authService->verifyEmail(
            correo: $request->getCorreo(),
            codigo: $request->getCodigo(),
            ip: $request->ip()
        );
    }

    public function resendVerificationEmail(Request $request): JsonResponse
    {
        $request->validate([
            'correo' => 'required|email',
        ]);

        return $this->authService->resendVerificationEmail(
            correo: strtolower(trim((string) $request->input('correo'))),
            ip: $request->ip()
        );
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate([
            'correo' => 'required|email',
        ]);

        return $this->authService->sendPasswordResetOtp(
            correo: strtolower(trim((string) $request->input('correo'))),
            ip: $request->ip()
        );
    }

    public function resetPasswordWithOtp(Request $request): JsonResponse
    {
        $request->validate([
            'correo'           => 'required|email',
            'codigo'           => 'required|string|size:6',
            'nueva_contrasena' => 'required|string|min:12|max:128',
        ]);

        return $this->authService->resetPasswordWithOtp(
            correo: strtolower(trim((string) $request->input('correo'))),
            codigo: $request->input('codigo'),
            nuevaContrasena: $request->input('nueva_contrasena'),
            ip: $request->ip()
        );
    }

    public function recoverWithMasterKey(Request $request): JsonResponse
    {
        $request->validate([
            'correo'           => 'required|email',
            'clave_maestra'    => 'required|string',
            'nueva_contrasena' => 'required|string|min:12|max:128',
        ]);

        return $this->authService->recoverWithMasterKey(
            correo: strtolower(trim((string) $request->input('correo'))),
            claveMaestra: (string) $request->input('clave_maestra'),
            nuevaContrasena: (string) $request->input('nueva_contrasena'),
            ip: $request->ip()
        );
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $usuario = $request->user();

        if (!$usuario->tokenCan('password-change') && !$usuario->tokenCan('*')) {
            return response()->json([
                'success' => false,
                'message' => 'No autorizado para cambiar clave en esta sesión.'
            ], Response::HTTP_FORBIDDEN);
        }

        $currentTokenId = $usuario->currentAccessToken()?->id;

        return $this->authService->changePassword(
            usuario: $usuario,
            nuevaContrasena: $request->input('nueva_contrasena'),
            contrasenaActual: $request->input('contrasena_actual'),
            currentTokenId: $currentTokenId,
            ip: $request->ip(),
            deviceToken: $this->dispositivoConfiableService->extraerTokenCookie($request)
        );
    }

    public function registerMfa(Request $request): JsonResponse
    {
        $usuario = $request->user();

        if (!$usuario->tokenCan('mfa-register')) {
            return response()->json([
                'success' => false,
                'message' => 'No autorizado.'
            ], Response::HTTP_FORBIDDEN);
        }

        return $this->authService->registerMfa($usuario);
    }

    public function confirmMfaRegistration(VerifyMfaRequest $request): JsonResponse
    {
        $usuario = $request->user();

        if (!$usuario->tokenCan('mfa-register') && !$usuario->tokenCan('mfa-verify')) {
            return response()->json([
                'success' => false,
                'message' => 'No autorizado.'
            ], Response::HTTP_FORBIDDEN);
        }

        return $this->authService->confirmMfaRegistration(
            $usuario,
            $request->input('otp_code')
        );
    }

    public function disableMfa(VerifyMfaRequest $request): JsonResponse
    {
        $usuario = $request->user();

        $request->validate([
            'contrasena' => 'required|string',
        ]);

        return $this->authService->disableMfa(
            $usuario,
            $request->input('otp_code'),
            $request->input('contrasena')
        );
    }

    public function verifyMfa(VerifyMfaRequest $request): JsonResponse
    {
        $usuario = $request->user();

        if (!$usuario->tokenCan('mfa-verify')) {
            return response()->json([
                'success' => false,
                'message' => 'No autorizado.'
            ], Response::HTTP_FORBIDDEN);
        }

        return $this->authService->verifyMfa(
            usuario: $usuario,
            otpCode: $request->input('otp_code'),
            userAgent: $request->userAgent(),
            ip: $request->ip()
        );
    }

    public function resendLoginOtp(Request $request): JsonResponse
    {
        $usuario = $request->user();

        if (!$usuario->tokenCan('mfa-verify')) {
            return response()->json([
                'success' => false,
                'message' => 'No autorizado.'
            ], Response::HTTP_FORBIDDEN);
        }

        return $this->authService->resendLoginOtp($usuario, $request->ip());
    }

    public function logout(Request $request): JsonResponse
    {
        $usuario = $request->user();

        if ($usuario) {
            if ($usuario->currentAccessToken() && method_exists($usuario->currentAccessToken(), 'delete')) {
                $usuario->currentAccessToken()->delete();
            }

            event(new SecurityEvent(
                evento: 'LOGOUT',
                actorId: $usuario->id_usuario,
                afectadoId: null
            ));
        }

        // Invalidar sesión web en guard web (destruye la cookie de sesión en Sanctum SPA)
        \Illuminate\Support\Facades\Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $forgetMfaCookie = cookie()->forget('mfa_challenge_token');

        // IMPORTANTE: NO revocar ni olvidar 'trusted_device_token' en logout regular.
        // La confianza del dispositivo se mantiene durante los 90 días para que el usuario
        // no tenga que volver a ingresar el código OTP al iniciar sesión en el mismo navegador.
        return response()->json([
            'success' => true,
            'message' => 'Sesión cerrada con éxito.',
        ])->withCookie($forgetMfaCookie);
    }

    public function me(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $usuario->loadMissing(['roles.permisos.modulo']);

        return response()->json([
            'success' => true,
            'usuario' => UsuarioResource::make($usuario),
        ]);
    }
}