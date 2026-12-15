<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Alquiler\AplicarMultaAlquilerRequest;
use App\Http\Requests\Alquiler\IndexAlquilerRequest;
use App\Http\Requests\Alquiler\StoreAlquilerRequest;
use App\Http\Requests\Alquiler\RegistrarDevolucionRequest;
use App\Http\Resources\AlquilerResource;
use App\Services\AlquilerService;
use App\Services\BarcodeService;
use App\Exceptions\CajaCerradaException;
use App\Exceptions\AlquilerException;
use App\Models\Alquiler;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

/**
 * AlquilerController
 *
 * Controlador de operaciones sobre el módulo de Alquileres.
 */
class AlquilerController extends Controller
{
    public function __construct(
        private readonly AlquilerService $alquilerService,
        private readonly BarcodeService $barcodeService,
    ) {}

    /**
     * Lista todos los contratos de alquiler con filtros y paginación.
     *
     * GET /admin/alquileres
     */
    public function index(IndexAlquilerRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Alquiler::class);

        $alquileres = $this->alquilerService->listar($request->validated());

        return AlquilerResource::collection($alquileres);
    }

    /**
     * Registra un nuevo contrato de alquiler.
     * POST /admin/alquileres
     */
    public function store(StoreAlquilerRequest $request): JsonResponse
    {
        $this->authorize('create', Alquiler::class);

        $idUsuario = $request->user()->id_usuario;

        try {
            $alquiler = $this->alquilerService->registrarAlquiler($request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Contrato de alquiler registrado con éxito.',
                'data'    => new AlquilerResource($this->alquilerService->obtenerDetalle($alquiler)),
            ], 201);

        } catch (CajaCerradaException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        } catch (AlquilerException $e) {
            Log::warning('Regla de negocio violada al registrar alquiler', [
                'id_usuario' => $idUsuario,
                'error'      => $e->getMessage()
            ]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Obtiene el detalle completo de un alquiler específico.
     * GET /admin/alquileres/{alquiler}
     */
    public function show(Alquiler $alquiler): JsonResponse
    {
        $this->authorize('view', $alquiler);

        return response()->json([
            'success' => true,
            'data'    => new AlquilerResource($this->alquilerService->obtenerDetalle($alquiler)),
        ]);
    }

    /**
     * Registra la devolución de prendas de un alquiler.
     * POST /admin/alquileres/{alquiler}/devolucion
     */
    public function registrarDevolucion(RegistrarDevolucionRequest $request, Alquiler $alquiler): JsonResponse
    {
        $this->authorize('update', $alquiler);

        $idUsuario = $request->user()->id_usuario;

        try {
            $alquiler = $this->alquilerService->registrarDevolucion($alquiler, $request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Devolución de alquiler registrada con éxito.',
                'data'    => new AlquilerResource($this->alquilerService->obtenerDetalle($alquiler)),
            ]);

        } catch (CajaCerradaException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        } catch (AlquilerException $e) {
            Log::warning('Regla de negocio violada al registrar devolución', [
                'id_alquiler' => $alquiler->id_alquiler,
                'id_usuario'  => $idUsuario,
                'error'       => $e->getMessage()
            ]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Aplica una multa (retraso o daño) a un alquiler.
     * POST /admin/alquileres/{alquiler}/multa
     */
    public function aplicarMulta(AplicarMultaAlquilerRequest $request, Alquiler $alquiler): JsonResponse
    {
        $this->authorize('update', $alquiler);

        $idUsuario = $request->user()->id_usuario;

        try {
            $monto = (float) $request->validated()['monto'];
            $tipo = $request->validated()['tipo'];
            $alquiler = $this->alquilerService->aplicarMulta($alquiler, $request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => "Multa por {$tipo} de Bs {$monto} aplicada exitosamente al alquiler #{$alquiler->id_alquiler}.",
                'data'    => new AlquilerResource($this->alquilerService->obtenerDetalle($alquiler)),
            ]);
        } catch (CajaCerradaException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        } catch (AlquilerException $e) {
            Log::warning('Regla de negocio violada al aplicar multa', [
                'id_alquiler' => $alquiler->id_alquiler,
                'id_usuario'  => $idUsuario,
                'error'       => $e->getMessage(),
            ]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Retorna los datos de la boleta de alquiler para impresión en formato JSON.
     * GET /admin/alquileres/{alquiler}/boleta
     */
    public function imprimirBoleta(Alquiler $alquiler): JsonResponse
    {
        $this->authorize('view', $alquiler);

        $alquiler = $this->alquilerService->obtenerDetalle($alquiler);

        $codigoBoleta = $this->alquilerService->generarCodigoBoleta($alquiler);
        $barcodeSVG   = $this->barcodeService->generateSVG($codigoBoleta, 40, 2, 4);

        return response()->json([
            'success'     => true,
            'tipo'        => 'alquiler',
            'codigo_boleta' => $codigoBoleta,
            'transaccion' => new AlquilerResource($alquiler),
            'barcode_svg' => $barcodeSVG,
            'pago'        => $alquiler->monto_recibido ?? $alquiler->total_alquiler,
            'cambio'      => $alquiler->cambio ?? 0,
        ]);
    }
}