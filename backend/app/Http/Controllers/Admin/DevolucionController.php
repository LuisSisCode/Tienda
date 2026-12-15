<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\VentaException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Devolucion\StoreDevolucionRequest;
use App\Http\Resources\DevolucionResource;
use App\Models\Venta;
use App\Models\Devolucion;
use App\Services\DevolucionService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class DevolucionController extends Controller
{
    public function __construct(
        private readonly DevolucionService $devolucionService
    ) {}

    /**
     * Lista todas las devoluciones.
     *
     * GET /admin/devoluciones
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Venta::class);

        $devoluciones = $this->devolucionService->listar($request->query());

        return DevolucionResource::collection($devoluciones);
    }

    /**
     * Muestra el detalle de una devolución específica.
     *
     * GET /admin/devoluciones/{devolucion}
     */
    public function show(Devolucion $devolucion): JsonResponse
    {
        $this->authorize('viewAny', Venta::class);

        $devolucion = $this->devolucionService->obtenerDetalle($devolucion);

        return response()->json([
            'success' => true,
            'data'    => new DevolucionResource($devolucion),
        ]);
    }

    /**
     * Registra una devolución (total o parcial) para una venta.
     *
     * POST /admin/ventas/{venta}/devolucion
     */
    public function store(StoreDevolucionRequest $request, Venta $venta): JsonResponse
    {
        // Reutilizamos el permiso 'revert' de la venta para autorizar reembolsos/devoluciones.
        $this->authorize('revert', $venta);

        $idUsuario = $request->user()->id_usuario;

        try {
            $devolucion = $this->devolucionService->registrarDevolucion(
                $venta,
                $request->validated(),
                $idUsuario
            );

            return response()->json([
                'success' => true,
                'message' => 'Devolución/Reembolso registrado con éxito.',
                'data'    => new DevolucionResource($devolucion->load(DevolucionService::RELACIONES_COMPLETAS)),
            ], 201);
        } catch (VentaException $e) {
            Log::warning('Regla de negocio violada al registrar devolución', [
                'id_venta'   => $venta->id_venta,
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
