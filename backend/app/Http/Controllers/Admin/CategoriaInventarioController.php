<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\CategoriaInventarioException;
use App\Http\Controllers\Controller;
use App\Http\Requests\CategoriaInventario\IndexCategoriaInventarioRequest;
use App\Http\Requests\CategoriaInventario\StoreCategoriaInventarioRequest;
use App\Http\Requests\CategoriaInventario\UpdateCategoriaInventarioRequest;
use App\Http\Resources\CategoriaInventarioResource;
use App\Models\CategoriaInventario;
use App\Services\CategoriaInventarioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CategoriaInventarioController extends Controller
{
    public function __construct(
        private readonly CategoriaInventarioService $categoriaInventarioService,
    ) {}

    public function index(IndexCategoriaInventarioRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', CategoriaInventario::class);

        $categorias = $this->categoriaInventarioService->listar($request->validated());

        return CategoriaInventarioResource::collection($categorias);
    }

    public function store(StoreCategoriaInventarioRequest $request): JsonResponse
    {
        $this->authorize('create', CategoriaInventario::class);

        try {
            $categoria = $this->categoriaInventarioService->crear($request->validated(), $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Categoría de inventario creada con éxito.',
                'data'    => new CategoriaInventarioResource($categoria),
            ], 201);
        } catch (CategoriaInventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function show(CategoriaInventario $categoriaInventario): JsonResponse
    {
        $this->authorize('view', $categoriaInventario);

        $categoria = $this->categoriaInventarioService->obtenerDetalle($categoriaInventario);

        return response()->json(['success' => true, 'data' => new CategoriaInventarioResource($categoria)]);
    }

    public function update(UpdateCategoriaInventarioRequest $request, CategoriaInventario $categoriaInventario): JsonResponse
    {
        $this->authorize('update', $categoriaInventario);

        if ($request->filled('id_inventario') && (int) $request->id_inventario !== $categoriaInventario->id_inventario) {
            $this->authorize('moverInventario', CategoriaInventario::class);
        }

        try {
            $categoria = $this->categoriaInventarioService->actualizar(
                $categoriaInventario,
                $request->validated(),
                $request->user()?->id_usuario
            );

            return response()->json([
                'success' => true,
                'message' => 'Categoría de inventario actualizada con éxito.',
                'data'    => new CategoriaInventarioResource($categoria),
            ]);
        } catch (CategoriaInventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function destroy(Request $request, CategoriaInventario $categoriaInventario): JsonResponse
    {
        $this->authorize('delete', $categoriaInventario);

        try {
            $this->categoriaInventarioService->eliminar($categoriaInventario, $request->user()?->id_usuario);

            return response()->json(['success' => true, 'message' => 'Categoría de inventario eliminada con éxito.']);
        } catch (CategoriaInventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }

    public function activar(Request $request, CategoriaInventario $categoriaInventario): JsonResponse
    {
        $this->authorize('activar', $categoriaInventario);

        try {
            $nuevoEstado = $request->has('activo') ? $request->boolean('activo') : !$categoriaInventario->activo;

            if ($nuevoEstado) {
                $this->categoriaInventarioService->activar($categoriaInventario, $request->user()?->id_usuario);
                $mensaje = 'Categoría activada y visible al público.';
            } else {
                $this->categoriaInventarioService->eliminar($categoriaInventario, $request->user()?->id_usuario);
                $mensaje = 'Categoría desactivada y oculta del público.';
            }

            return response()->json([
                'success' => true,
                'message' => $mensaje,
                'data'    => new CategoriaInventarioResource($categoriaInventario->fresh()),
            ]);
        } catch (CategoriaInventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }
}