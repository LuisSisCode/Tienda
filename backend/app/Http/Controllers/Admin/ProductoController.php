<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ProductoException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Producto\IndexProductoRequest;
use App\Http\Requests\Producto\StoreProductoRequest;
use App\Http\Requests\Producto\UpdateProductoRequest;
use App\Http\Resources\ProductoAdminResource;
use App\Models\Producto;
use App\Services\ProductoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Controlador HTTP para el recurso Producto.
 *
 * Responsabilidades ÚNICAS de este controlador:
 *   1. Recibir la petición HTTP validada (FormRequest).
 *   2. Invocar la Policy de autorización.
 *   3. Delegar la lógica al ProductoService.
 *   4. Retornar la respuesta HTTP apropiada (Resource / JsonResponse).
 *
 * NO contiene lógica de negocio, NO accede a la BD directamente,
 * NO gestiona transacciones, NO gestiona queries de filtrado.
 */
class ProductoController extends Controller
{
    public function __construct(
        private readonly ProductoService $productoService,
    ) {}

    /**
     * Lista productos con paginación, filtros y búsqueda.
     *
     * GET /admin/productos
     */
    public function index(IndexProductoRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Producto::class);

        $productos = $this->productoService->listar($request->validated());

        return ProductoAdminResource::collection($productos);
    }

    /**
     * Muestra un producto con todo su detalle: categoría, variantes, piezas y fotos.
     *
     * GET /admin/productos/{producto}
     */
    public function show(Producto $producto): JsonResponse
    {
        $this->authorize('view', $producto);

        $producto = $this->productoService->obtenerDetalle($producto);

        return response()->json([
            'success' => true,
            'data'    => new ProductoAdminResource($producto),
        ]);
    }

    /**
     * Crea un nuevo producto.
     * Registra automáticamente el usuario creador en auditoría.
     *
     * POST /admin/productos
     */
    public function store(StoreProductoRequest $request): JsonResponse
    {
        $this->authorize('create', Producto::class);

        $producto = $this->productoService->crearProducto(
            $request->validated(),
            $request->user()->id_usuario,
        );

        return response()->json([
            'success' => true,
            'message' => 'Producto creado con éxito.',
            'data'    => new ProductoAdminResource($producto),
        ], 201);
        // Cualquier \Throwable no capturado sube al Handler global → 500 genérico.
    }

    /**
     * Actualiza los datos de un producto.
     * Registra automáticamente el usuario que actualizó.
     *
     * PUT /admin/productos/{producto}
     */
    public function update(UpdateProductoRequest $request, Producto $producto): JsonResponse
    {
        $this->authorize('update', $producto);

        $producto = $this->productoService->actualizarProducto(
            $producto,
            $request->validated(),
            $request->user()->id_usuario,
        );

        return response()->json([
            'success' => true,
            'message' => 'Producto actualizado con éxito.',
            'data'    => new ProductoAdminResource($producto),
        ]);
    }

    /**
     * Elimina un producto.
     * No se puede eliminar si tiene variantes o piezas únicas asociadas.
     * Alternativa recomendada: desactivar con activo=false.
     *
     * DELETE /admin/productos/{producto}
     */
    public function destroy(Request $request, Producto $producto): JsonResponse
    {
        $this->authorize('delete', $producto);

        try {
            $this->productoService->eliminarProducto(
                $producto,
                $request->user()->id_usuario,
            );

            return response()->json([
                'success' => true,
                'message' => 'Producto desactivado con éxito.',
            ]);
        } catch (ProductoException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 409);
        }
    }

    /**
     * Reactiva lógicamente un producto desactivado (activo = true).
     *
     * PATCH /admin/productos/{producto}/activar
     */
    public function activar(Request $request, Producto $producto): JsonResponse
    {
        $this->authorize('update', $producto);

        $this->productoService->activarProducto(
            $producto,
            $request->user()->id_usuario
        );

        return response()->json([
            'success' => true,
            'message' => 'Producto reactivado con éxito.',
        ]);
    }

    /**
     * Busca un producto por coincidencia exacta en su código de barras.
     *
     * GET /admin/productos/buscar-por-codigo/{codigo}
     */
    public function buscarPorCodigo(string $codigo): JsonResponse
    {
        $this->authorize('viewAny', Producto::class);

        try {
            $producto = $this->productoService->buscarPorCodigo($codigo);

            return response()->json([
                'success' => true,
                'data'    => new ProductoAdminResource($producto),
            ]);
        } catch (ProductoException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 404);
        }
    }

    /**
     * Genera la etiqueta PNG con el código de barras Code128 del producto.
     *
     * DECISIÓN DE SEGURIDAD / AUTORIZACIÓN:
     * Cualquier usuario autenticado con acceso a lectura del módulo Inventario (`Inventario,puede_ver`)
     * está autorizado para generar e imprimir etiquetas físicas ($this->authorize('view', $producto)),
     * ya que el personal operativo de caja, ventas y depósito requiere imprimir etiquetas físicas
     * sin necesidad de privilegios de edición avanzada (`productos.editar.avanzado`).
     *
     * GET /admin/productos/{producto}/codigo-barras
     */
    public function generarCodigoBarras(Producto $producto)
    {
        $this->authorize('view', $producto);

        $pngBinary = $this->productoService->generarImagenCodigoBarras($producto);

        return response($pngBinary, 200, [
            'Content-Type'        => 'image/png',
            'Content-Disposition' => 'inline; filename="barcode-' . $producto->id_producto . '.png"',
        ]);
    }
}
