<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\PiezaUnicaException;
use App\Http\Controllers\Controller;
use App\Http\Requests\PiezaUnica\IndexPiezaUnicaRequest;
use App\Http\Requests\PiezaUnica\StorePiezaUnicaRequest;
use App\Http\Requests\PiezaUnica\UpdatePiezaUnicaRequest;
use App\Http\Resources\PiezaUnicaResource;
use App\Models\PiezaUnica;
use App\Services\PiezaUnicaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

/**
 * Controlador HTTP para el recurso PiezaUnica.
 *
 * Responsabilidades ÚNICAS de este controlador:
 *   1. Recibir la petición HTTP validada (FormRequest).
 *   2. Invocar la Policy de autorización ($this->authorize).
 *   3. Delegar la lógica al PiezaUnicaService.
 *   4. Retornar la respuesta HTTP apropiada (Resource / JsonResponse / View).
 *
 * NO contiene lógica de negocio, NO accede a la BD directamente,
 * NO gestiona transacciones.
 */
class PiezaUnicaController extends Controller
{
    public function __construct(
        private readonly PiezaUnicaService $piezaService,
    ) {}

    /**
     * Lista piezas únicas con paginación y filtros.
     *
     * GET /admin/piezas
     */
    public function index(IndexPiezaUnicaRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', PiezaUnica::class);

        $piezas = $this->piezaService->listar($request->validated());

        return PiezaUnicaResource::collection($piezas);
    }

    /**
     * Muestra una pieza única con producto y fotos.
     *
     * GET /admin/piezas/{pieza}
     */
    public function show(PiezaUnica $pieza): JsonResponse
    {
        $this->authorize('view', $pieza);

        $pieza = $this->piezaService->obtenerDetalle($pieza);

        return response()->json([
            'success' => true,
            'data'    => new PiezaUnicaResource($pieza),
        ]);
    }

    /**
     * Registra una nueva pieza única.
     * Verifica que el producto sea de tipo 'pieza_unica' y esté activo.
     *
     * POST /admin/piezas
     */
    public function store(StorePiezaUnicaRequest $request): JsonResponse
    {
        $this->authorize('create', PiezaUnica::class);

        $idUsuario = $request->user()->id_usuario;

        try {
            $pieza = $this->piezaService->registrarPieza(
                $request->validated(),
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Pieza única registrada con éxito.',
                'data'    => new PiezaUnicaResource($pieza),
            ], 201);
        } catch (PiezaUnicaException $e) {
            Log::warning('Regla de negocio violada al registrar pieza única', [
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Actualiza los datos de una pieza única.
     * Bloqueado para piezas en estado 'vendida' o 'alquilada'.
     *
     * PUT /admin/piezas/{pieza}
     */
    public function update(UpdatePiezaUnicaRequest $request, PiezaUnica $pieza): JsonResponse
    {
        $this->authorize('update', $pieza);

        $idUsuario = $request->user()->id_usuario;

        try {
            $pieza = $this->piezaService->actualizarPieza(
                $pieza,
                $request->validated(),
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Pieza única actualizada con éxito.',
                'data'    => new PiezaUnicaResource($pieza),
            ]);
        } catch (PiezaUnicaException $e) {
            Log::warning('Regla de negocio violada al actualizar pieza única', [
                'pieza_id'   => $pieza->id_pieza,
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Elimina una pieza única.
     * Solo se puede eliminar si está en estado 'disponible', 'baja' o 'en_mantenimiento'
     * y no tiene historial de ventas/alquileres.
     *
     * DELETE /admin/piezas/{pieza}
     */
    public function destroy(Request $request, PiezaUnica $pieza): JsonResponse
    {
        $this->authorize('delete', $pieza);

        $idUsuario = $request->user()->id_usuario;

        try {
            $this->piezaService->eliminarPieza(
                $pieza,
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Pieza única eliminada con éxito.',
            ]);
        } catch (PiezaUnicaException $e) {
            Log::warning('Conflicto/regla de negocio violada al eliminar pieza única', [
                'pieza_id'   => $pieza->id_pieza,
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->getCode() === 409 ? 409 : 422);
        }
    }
}
