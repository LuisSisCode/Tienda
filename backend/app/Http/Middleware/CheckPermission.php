<?php

namespace App\Http\Middleware;

use App\Enums\EstadoUsuario;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckPermission
{
    public function handle(Request $request, Closure $next, string $modulo, string $permiso): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'No autenticado.',
            ], 401);
        }

        // FIX: un usuario desactivado no debe pasar, sin importar sus roles/permisos.
        if ($user->estado !== EstadoUsuario::ACTIVO) {
            return response()->json([
                'success' => false,
                'message' => 'Cuenta inactiva. Contacta a un administrador.',
            ], 403);
        }

        if ($user->hasPermission($modulo, $permiso)) {
            return $next($request);
        }

        return response()->json([
            'success' => false,
            'message' => 'No autorizado. Requiere permiso de ' . $permiso . ' en el módulo ' . $modulo . '.',
        ], 403);
    }
}