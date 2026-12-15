<?php

namespace App\Http\Middleware;

use App\Enums\EstadoUsuario;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAccountIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user) {
            if ($user->estado !== EstadoUsuario::ACTIVO) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cuenta inactiva. Contacta a un administrador.',
                ], Response::HTTP_FORBIDDEN);
            }

            $abilities = (array) ($user->currentAccessToken()?->abilities ?? []);

            // Bloquear tokens temporales de desafío 2FA
            if (in_array('mfa-verify', $abilities, true) || in_array('mfa-register', $abilities, true)) {
                return response()->json([
                    'success' => false,
                    'error'   => 'MFA_CHALLENGE_REQUIRED',
                    'message' => 'Debe completar la verificación de dos factores antes de acceder.'
                ], Response::HTTP_FORBIDDEN);
            }
        }

        return $next($request);
    }
}
