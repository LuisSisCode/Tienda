<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\InventarioException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventario\IndexInventarioRequest;
use App\Http\Requests\Inventario\StoreInventarioRequest;
use App\Http\Requests\Inventario\UpdateInventarioRequest;
use App\Http\Resources\InventarioResource;
use App\Models\Inventario;
use App\Services\InventarioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class InventarioController extends Controller
{
    public function __construct(
        private readonly InventarioService $inventarioService,
    ) {}

    public function index(IndexInventarioRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Inventario::class);

        $inventarios = $this->inventarioService->listar(
            $request->input('activo'),
            $request->input('buscar')
        );

        return InventarioResource::collection($inventarios);
    }

    public function store(StoreInventarioRequest $request): JsonResponse
    {
        $this->authorize('create', Inventario::class);

        try {
            $datos = $request->validated();
            if ($request->hasFile('foto')) {
                $datos['foto'] = $request->file('foto');
            }
            $inventario = $this->inventarioService->crear($datos, $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Inventario creado con éxito.',
                'data'    => new InventarioResource($inventario),
            ], 201);
        } catch (InventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function show(Inventario $inventario): JsonResponse
    {
        $this->authorize('view', $inventario);

        $inventario = $this->inventarioService->obtenerDetalle($inventario);

        return response()->json(['success' => true, 'data' => new InventarioResource($inventario)]);
    }

    public function update(UpdateInventarioRequest $request, Inventario $inventario): JsonResponse
    {
        $this->authorize('update', $inventario);

        try {
            $datos = $request->validated();
            if ($request->hasFile('foto')) {
                $datos['foto'] = $request->file('foto');
            }
            $inventario = $this->inventarioService->actualizar($inventario, $datos, $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Inventario actualizado con éxito.',
                'data'    => new InventarioResource($inventario),
            ]);
        } catch (InventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function destroy(Request $request, Inventario $inventario): JsonResponse
    {
        $this->authorize('delete', $inventario);

        try {
            $this->inventarioService->eliminar($inventario, $request->user()?->id_usuario);

            return response()->json(['success' => true, 'message' => 'Inventario eliminado con éxito.']);
        } catch (InventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }

    public function activar(Request $request, Inventario $inventario): JsonResponse
    {
        $this->authorize('activar', $inventario);

        try {
            $nuevoEstado = $request->has('activo') ? $request->boolean('activo') : !$inventario->activo;

            if ($nuevoEstado) {
                $this->inventarioService->activar($inventario, $request->user()?->id_usuario);
                $mensaje = 'Línea de inventario activada y visible al público.';
            } else {
                $this->inventarioService->eliminar($inventario, $request->user()?->id_usuario);
                $mensaje = 'Línea de inventario desactivada y oculta del público.';
            }

            return response()->json([
                'success' => true,
                'message' => $mensaje,
                'data'    => new InventarioResource($inventario->fresh()),
            ]);
        } catch (InventarioException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }
}