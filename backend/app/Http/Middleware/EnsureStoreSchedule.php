<?php

namespace App\Http\Middleware;

use App\Services\Auth\HorarioTiendaService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureStoreSchedule
{
    public function __construct(
        private readonly HorarioTiendaService $horarioTiendaService
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user) {
            $verificacion = $this->horarioTiendaService->usuarioPuedeOperar($user);

            if (!$verificacion['permitido']) {
                return response()->json([
                    'success'            => false,
                    'error'              => 'OUTSIDE_STORE_HOURS',
                    'message'            => $verificacion['mensaje'] ?? 'Acceso no permitido fuera del horario de la tienda.',
                    'horario_permitido'  => $verificacion['horario'] ?? null,
                ], Response::HTTP_FORBIDDEN);
            }
        }

        return $next($request);
    }
}
