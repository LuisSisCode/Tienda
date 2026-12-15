<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\CajaException;
use App\Exceptions\CajaCerradaException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Caja\AbrirCajaRequest;
use App\Http\Requests\Caja\CerrarCajaRequest;
use App\Http\Requests\Caja\IndexCajaRequest;
use App\Http\Requests\Caja\RegistrarMovimientoCajaRequest;
use App\Http\Resources\CajaResource;
use App\Models\Caja;
use App\Services\CajaService;
use App\Enums\EstadoCaja;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class CajaController extends Controller
{
    public function __construct(
        private readonly CajaService $cajaService,
    ) {}

    public function index(IndexCajaRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Caja::class);

        $query = Caja::with(['usuarioApertura', 'usuarioCierre'])
            ->where('es_prueba', false);
        $filtros = $request->validated();

        $user = $request->user();
        if ($user && !$user->esAdministrador()) {
            // No-administradores (incluido Encargado): ESTRICTAMENTE sus propias cajas
            $query->where(function ($q) use ($user) {
                $q->where('id_usuario_apertura', $user->id_usuario)
                  ->orWhere('id_usuario_cierre', $user->id_usuario);
            });
        }

        if (!empty($filtros['estado'])) {
            $query->where('estado', $filtros['estado']);
        }

        if (!empty($filtros['id_usuario'])) {
            $userId = (int) $filtros['id_usuario'];
            $query->where(function ($q) use ($userId) {
                $q->where('id_usuario_apertura', $userId)
                  ->orWhere('id_usuario_cierre', $userId);
            });
        }

        if (!empty($filtros['desde'])) {
            $query->where('fecha_apertura', '>=', $filtros['desde'] . ' 00:00:00');
        }

        if (!empty($filtros['hasta'])) {
            $query->where('fecha_apertura', '<=', $filtros['hasta'] . ' 23:59:59');
        }

        $sortBy  = $filtros['sort_by'] ?? 'fecha_apertura';
        $sortDir = $filtros['sort_dir'] ?? 'desc';
        $perPage = $filtros['per_page'] ?? 15;

        $cajas = $query->orderBy($sortBy, $sortDir)->paginate($perPage);

        return CajaResource::collection($cajas);
    }

    public function getActiva(): JsonResponse
    {
        $this->authorize('viewAny', Caja::class);

        $resumen = $this->cajaService->obtenerResumenCaja();

        if (!$resumen['activa']) {
            return response()->json([
                'success' => true,
                'data'    => [
                    'activa' => false,
                    'caja'   => null,
                ],
                'message' => 'No hay ninguna caja abierta en este momento.',
            ], 200);
        }

        return response()->json([
            'success' => true,
            'data'    => $resumen,
        ]);
    }

    public function resumen(int $id): JsonResponse
    {
        $caja = Caja::findOrFail($id);
        $this->authorize('view', $caja);

        $resumen = $this->cajaService->obtenerResumenCaja($caja);

        return response()->json([
            'success' => true,
            'data'    => $resumen,
        ]);
    }

    public function descargarPdf(int $id): JsonResponse
    {
        $caja = Caja::with(['usuarioApertura', 'usuarioCierre'])->findOrFail($id);
        $this->authorize('view', $caja);

        $resumen = $this->cajaService->obtenerResumenCaja($caja);

        return response()->json([
            'success'     => true,
            'caja'        => $caja,
            'resumen'     => $resumen['resumen'] ?? [],
            'movimientos' => $resumen['movimientos'] ?? [],
        ]);
    }

    public function registrarMovimiento(RegistrarMovimientoCajaRequest $request): JsonResponse
    {
        $this->authorize('registrarMovimiento', Caja::class);

        $validated = $request->validated();

        try {
            $mov = $this->cajaService->registrarMovimientoCaja($validated, $request->user()->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Movimiento de caja registrado correctamente.',
                'data'    => $mov,
            ], 201);
        } catch (\App\Exceptions\FinanzasException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (CajaCerradaException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }

    public function abrir(AbrirCajaRequest $request): JsonResponse
    {
        $this->authorize('create', Caja::class);

        try {
            $caja = $this->cajaService->abrirCaja(
                (float) $request->monto_apertura,
                $request->user()->id_usuario,
                $request->observaciones
            );

            return response()->json([
                'success' => true,
                'message' => 'Caja abierta con éxito.',
                'data'    => new CajaResource($caja->load('usuarioApertura')),
            ], 201);
        } catch (CajaException $e) {
            Log::warning('Regla de negocio violada al abrir caja', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function cerrar(CerrarCajaRequest $request): JsonResponse
    {
        $this->authorize('close', Caja::class);

        try {
            $caja = $this->cajaService->cerrarCaja(
                (float) $request->monto_cierre,
                $request->user()->id_usuario,
                $request->observaciones
            );

            return response()->json([
                'success' => true,
                'message' => 'Caja cerrada con éxito.',
                'data'    => new CajaResource($caja->load(['usuarioApertura', 'usuarioCierre'])),
            ]);
        } catch (CajaCerradaException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        } catch (CajaException $e) {
            Log::warning('Regla de negocio violada al cerrar caja', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (\RuntimeException $e) {
            // M-2: el observer Caja::booted() lanza RuntimeException si se intenta
            // modificar una caja ya cerrada (condición de carrera extrema).
            Log::error('Intento de modificación sobre caja cerrada durante cerrar()', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'La caja ya fue cerrada por otro proceso. Recargá la página.'], 409);
        }
    }
}