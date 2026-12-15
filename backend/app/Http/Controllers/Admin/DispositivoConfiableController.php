<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\Auth\DispositivoConfiableService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class DispositivoConfiableController extends Controller
{
    public function __construct(
        private readonly DispositivoConfiableService $dispositivoConfiableService
    ) {}

    /**
     * GET /api/admin/perfil/dispositivos-confiables
     * Lista los dispositivos de confianza activos del usuario autenticado.
     */
    public function index(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $tokenActual = $this->dispositivoConfiableService->extraerTokenCookie($request);

        $dispositivos = $this->dispositivoConfiableService->listarDispositivos($usuario, $tokenActual);

        return response()->json([
            'success' => true,
            'data'    => $dispositivos,
        ]);
    }

    /**
     * DELETE /api/admin/perfil/dispositivos-confiables/{id}
     * Revoca un dispositivo de confianza perteneciente al usuario autenticado.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $usuario = $request->user();
        $tokenActual = $this->dispositivoConfiableService->extraerTokenCookie($request);
        $currentHash = !empty($tokenActual) ? hash('sha256', $tokenActual) : null;

        $dispositivo = \App\Models\DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->where('id_dispositivo', $id)
            ->first();

        if (!$dispositivo) {
            return response()->json([
                'success' => false,
                'message' => 'Dispositivo no encontrado o no pertenece a tu cuenta.',
            ], Response::HTTP_NOT_FOUND);
        }

        $esActual = $currentHash !== null && hash_equals($dispositivo->device_token_hash, $currentHash);
        $this->dispositivoConfiableService->revocarDispositivoPorId($usuario, $id);

        $response = response()->json([
            'success' => true,
            'message' => 'Dispositivo revocado exitosamente.',
        ]);

        if ($esActual) {
            $response->withCookie($this->dispositivoConfiableService->olvidarCookieDispositivo());
        }

        return $response;
    }
}
