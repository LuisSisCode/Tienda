<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePasswordIsChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user) {
            $abilities = (array) ($user->currentAccessToken()?->abilities ?? []);

            // 1. Bloquear tokens temporales de desafío 2FA (CRIT-1 Fix)
            if (in_array('mfa-verify', $abilities, true) || in_array('mfa-register', $abilities, true)) {
                return response()->json([
                    'success' => false,
                    'error'   => 'MFA_CHALLENGE_REQUIRED',
                    'message' => 'Debe completar la verificación de dos factores antes de acceder al sistema.'
                ], Response::HTTP_FORBIDDEN);
            }

            // 2. Bloquear tokens temporales de cambio forzado de clave
            if (!$user->password_changed || in_array('password-change', $abilities, true)) {
                // Permitir únicamente acceder al endpoint de cambio de contraseña
                if (!$request->is('api/admin/auth/change-password')) {
                    return response()->json([
                        'success' => false,
                        'error'   => 'FORCE_PASSWORD_CHANGE',
                        'message' => 'Debe cambiar su contraseña temporal antes de acceder al sistema.'
                    ], Response::HTTP_FORBIDDEN);
                }
            }
        }

        return $next($request);
    }
}
