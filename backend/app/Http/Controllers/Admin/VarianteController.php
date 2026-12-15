<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\VarianteException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Variante\IndexVarianteRequest;
use App\Http\Requests\Variante\StoreVarianteRequest;
use App\Http\Requests\Variante\UpdateVarianteRequest;
use App\Http\Resources\VarianteResource;
use App\Models\VarianteProducto;
use App\Services\BarcodeService;
use App\Services\VarianteService;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class VarianteController extends Controller
{
    public function __construct(
        private readonly VarianteService $varianteService,
        private readonly BarcodeService $barcodeService,
    ) {}

    /**
     * Lista variantes con filtros y paginación.
     *
     * GET /admin/variantes
     * Query params: id_producto, activo, buscar, stock_bajo, per_page (máx. 100)
     */
    public function index(IndexVarianteRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', VarianteProducto::class);

        $variantes = $this->varianteService->listar($request->validated());

        return VarianteResource::collection($variantes);
    }

    /**
     * Crea una nueva variante de producto.
     *
     * POST /admin/variantes
     */
    public function store(StoreVarianteRequest $request): JsonResponse
    {
        $this->authorize('create', VarianteProducto::class);

        $idUsuario = $request->user()->id_usuario;

        try {
            $variante = $this->varianteService->crearVariante(
                $request->validated(),
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Variante creada con éxito.',
                'data'    => new VarianteResource(
                    $variante->load(VarianteService::RELACIONES_COMPLETAS)
                ),
            ], 201);
        } catch (VarianteException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
        // Cualquier otra excepción sube al Handler global -> 500 genérico, sin fuga de info.
    }

    /**
     * Muestra el detalle de una variante específica con producto y fotos.
     *
     * GET /admin/variantes/{variante}
     */
    public function show(VarianteProducto $variante): JsonResponse
    {
        $this->authorize('view', $variante);

        $variante = $this->varianteService->obtenerDetalle($variante);

        return response()->json([
            'success' => true,
            'data'    => new VarianteResource($variante),
        ]);
    }

    /**
     * Actualiza los datos de una variante.
     * No permite cambiar el producto padre (id_producto es inmutable).
     *
     * PUT /admin/variantes/{variante}
     */
    public function update(UpdateVarianteRequest $request, VarianteProducto $variante): JsonResponse
    {
        $this->authorize('update', $variante);

        $idUsuario = $request->user()->id_usuario;

        try {
            $variante = $this->varianteService->actualizarVariante(
                $variante,
                $request->validated(),
                $idUsuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Variante actualizada con éxito.',
                'data'    => new VarianteResource($variante),
            ]);
        } catch (VarianteException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Elimina una variante.
     * No se puede eliminar si tiene ventas asociadas o stock actual > 0.
     *
     * DELETE /admin/variantes/{variante}
     */
    public function destroy(VarianteProducto $variante): JsonResponse
    {
        $this->authorize('delete', $variante);

        $idUsuario = auth()->user()->id_usuario;

        try {
            $this->varianteService->eliminarVariante($variante, $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Variante eliminada con éxito.',
            ]);
        } catch (VarianteException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 409);
        }
    }

    /**
     * Retorna los datos para la etiqueta de la variante (Frontend React se encarga de la impresión).
     *
     * GET /admin/variantes/{variante}/etiqueta
     */
    public function imprimirEtiqueta(VarianteProducto $variante): JsonResponse
    {
        $this->authorize('imprimirEtiqueta', $variante);

        $variante->loadMissing(['producto', 'tallaRelacion', 'colorRelacion']);

        $codigoBarra = $variante->codigo_barra;

        if (empty($codigoBarra)) {
            return response()->json([
                'success' => false,
                'message' => 'La variante no tiene código de barras asignado.',
            ], 400);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'id_variante'     => $variante->id_variante,
                'id_producto'     => $variante->id_producto,
                'producto_nombre' => $variante->producto?->nombre_p ?? 'Producto',
                'talla'           => $variante->tallaRelacion?->valor ?? $variante->talla,
                'color'           => $variante->colorRelacion?->nombre ?? $variante->color,
                'precio'          => $variante->precio_venta ?? $variante->producto?->precio_venta_base ?? 0,
                'codigo_barra'    => $codigoBarra,
            ],
        ]);
    }
}
