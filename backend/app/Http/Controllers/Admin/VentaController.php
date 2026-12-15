<?php

namespace App\Http\Controllers\Admin;

use App\Enums\EstadoCaja;
use App\Exceptions\VentaException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Venta\IndexVentaRequest;
use App\Http\Requests\Venta\PrintBoletaRequest;
use App\Http\Requests\Venta\RevertVentaRequest;
use App\Http\Requests\Venta\StoreVentaRequest;
use App\Http\Resources\VentaResource;
use App\Models\Caja;
use App\Models\Venta;
use App\Services\BarcodeService;
use App\Services\ReversionVentaService;
use App\Services\VentaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class VentaController extends Controller
{
    public function __construct(
        private readonly VentaService $ventaService,
        private readonly ReversionVentaService $reversionService,
        private readonly BarcodeService $barcodeService,
    ) {}

    /**
     * Lista todas las ventas con filtros y paginación.
     *
     * GET /admin/ventas
     */
    public function index(IndexVentaRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Venta::class);

        $user = $request->user();
        $filtros = $request->validated();

        if ($user && ! $user->esAdministrador()) {
            // No-administradores (Encargado, Cajero): ESTRICTAMENTE sus propias ventas
            $filtros['id_usuario'] = $user->id_usuario;

            // Si no se especificó un término de búsqueda específico, acotar al turno activo
            if (empty($filtros['buscar'])) {
                $cajaAbierta = Caja::where('estado', EstadoCaja::ABIERTA->value)->first();
                if ($cajaAbierta) {
                    $filtros['id_caja'] = $cajaAbierta->id_caja;
                } else {
                    // Si no hay caja abierta en este momento, filtrar por las ventas de hoy
                    if (empty($filtros['fecha_desde'])) {
                        $filtros['fecha_desde'] = now()->toDateString();
                    }
                }
            }
        }

        $ventas = $this->ventaService->listar($filtros);

        return VentaResource::collection($ventas);
    }

    /**
     * Registra una nueva venta.
     *
     * POST /admin/ventas
     */
    public function store(StoreVentaRequest $request): JsonResponse
    {
        $this->authorize('create', Venta::class);

        $idUsuario = $request->user()->id_usuario;

        try {
            $venta = $this->ventaService->registrarVenta($request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Venta registrada con éxito.',
                'data'    => new VentaResource($venta->load(VentaService::RELACIONES_COMPLETAS)),
            ], 201);
        } catch (VentaException $e) {
            Log::warning('Regla de negocio violada al registrar venta', [
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
        // Cualquier otra excepción sube al Handler global -> 500 genérico, sin fuga de info.
    }

    /**
     * Muestra el detalle de una venta específica.
     *
     * GET /admin/ventas/{venta}
     */
    public function show(Venta $venta): JsonResponse
    {
        $this->authorize('view', $venta);

        $venta = $this->ventaService->obtenerDetalle($venta);

        return response()->json([
            'success' => true,
            'data'    => new VentaResource($venta),
        ]);
    }

    /**
     * Revierte / anula una venta completa.
     *
     * POST /admin/ventas/{venta}/revert
     */
    public function revert(RevertVentaRequest $request, Venta $venta): JsonResponse
    {
        $this->authorize('revert', $venta);

        $idUsuario = $request->user()->id_usuario;

        try {
            $venta = $this->reversionService->revertirVenta(
                $venta,
                $request->validated()['motivo'],
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Venta revertida/anulada con éxito.',
                'data'    => new VentaResource($venta->load(VentaService::RELACIONES_COMPLETAS)),
            ]);
        } catch (VentaException $e) {
            Log::warning('No se pudo revertir la venta', [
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

    /**
     * Elimina / revierte una venta (RESTful DELETE).
     *
     * DELETE /admin/ventas/{venta}
     */
    public function destroy(RevertVentaRequest $request, Venta $venta): JsonResponse
    {
        return $this->revert($request, $venta);
    }

    /**
     * Retorna los datos de la boleta de venta para impresión en formato JSON.
     *
     * GET /admin/ventas/{venta}/boleta
     */
    public function imprimirBoleta(PrintBoletaRequest $request, Venta $venta): JsonResponse
    {
        $this->authorize('view', $venta);

        $venta = $this->ventaService->obtenerDetalle($venta);

        $codigoBoleta = $this->ventaService->generarCodigoBoleta($venta);
        $barcodeSVG   = $this->barcodeService->generateSVG($codigoBoleta, 40, 2, 4);

        return response()->json([
            'success'     => true,
            'tipo'        => 'venta',
            'codigo_boleta' => $codigoBoleta,
            'transaccion' => new VentaResource($venta),
            'barcode_svg' => $barcodeSVG,
            'pago'        => $venta->monto_recibido,
            'cambio'      => $venta->cambio,
        ]);
    }
}