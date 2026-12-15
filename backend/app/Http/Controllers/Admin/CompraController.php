<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\CompraException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Compra\IndexCompraRequest;
use App\Http\Requests\Compra\StoreCompraRequest;
use App\Services\Compras\ComprasService;
use App\Models\Compra;
use Illuminate\Http\JsonResponse;

class CompraController extends Controller
{
    public function __construct(
        private readonly ComprasService $comprasService,
    ) {}

    /**
     * Consulta el saldo acumulado disponible de cajas cerradas para compras.
     *
     * GET /admin/compras/saldo-cajas-cerradas
     */
    public function saldoCajasCerradas(): JsonResponse
    {
        $this->authorize('viewAny', Compra::class);

        return response()->json([
            'success' => true,
            'data'    => $this->comprasService->obtenerSaldoCajasCerradas(),
        ]);
    }

    /**
     * Lista todas las compras con filtros y paginación.
     *
     * GET /admin/compras
     */
    public function index(IndexCompraRequest $request): JsonResponse
    {
        $this->authorize('viewAny', Compra::class);

        $resultado = $this->comprasService->obtener($request->validated());

        return response()->json($resultado);
    }

    /**
     * Registra una nueva compra.
     *
     * POST /admin/compras
     */
    public function store(StoreCompraRequest $request): JsonResponse
    {
        $this->authorize('create', Compra::class);

        $idUsuario = $request->user()->id_usuario;

        try {
            $compraInfo = $this->comprasService->registrar($request->validated(), $idUsuario);
        } catch (CompraException $e) {
            // MED-2: error de dominio de compras (producto inexistente, datos inválidos)
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        } catch (\RuntimeException $e) {
            // RuntimeException: configuración faltante (ej. categoría financiera no sembrada)
            return response()->json([
                'success' => false,
                'message' => 'Error de configuración del sistema: ' . $e->getMessage() .
                             ' Contacte al administrador.',
            ], 503);
        }

        return response()->json([
            'success' => true,
            'message' => 'Compra registrada con éxito.',
            'data'    => $compraInfo,
        ], 201);
    }

    /**
     * Muestra el detalle de una compra específica.
     * HIGH-2: pasa el modelo Eloquent directamente al servicio (evita re-query y IDOR futuro).
     *
     * GET /admin/compras/{compra}
     */
    public function show(Compra $compra): JsonResponse
    {
        $this->authorize('view', $compra);

        // HIGH-2: pasar modelo directamente — el servicio ya no necesita re-buscar por ID
        $resultado = $this->comprasService->obtenerDetalle($compra);

        return response()->json([
            'success' => true,
            'data'    => $resultado,
        ]);
    }

    /**
     * Actualiza una compra existente (solo administradores).
     *
     * PUT /admin/compras/{compra}
     */
    public function update(\App\Http\Requests\Compra\UpdateCompraRequest $request, Compra $compra): JsonResponse
    {
        $this->authorize('update', $compra);

        $idUsuario = $request->user()->id_usuario;

        try {
            $resultado = $this->comprasService->actualizar($compra, $request->validated(), $idUsuario);
        } catch (CompraException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Compra actualizada con éxito.',
            'data'    => $resultado,
        ]);
    }

    /**
     * Anula / revierte una compra existente (solo administradores).
     *
     * DELETE /admin/compras/{compra}
     */
    public function destroy(\App\Http\Requests\Compra\AnularCompraRequest $request, Compra $compra): JsonResponse
    {
        $this->authorize('delete', $compra);

        $idUsuario = $request->user()->id_usuario;
        $motivo = $request->validated()['motivo'];

        try {
            $compraAnulada = $this->comprasService->anular($compra, $motivo, $idUsuario);
        } catch (CompraException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Compra anulada y revertida con éxito.',
            'data'    => $compraAnulada,
        ]);
    }
}
