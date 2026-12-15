<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\CategoriaFinancieroException;
use App\Http\Controllers\Controller;
use App\Http\Requests\CategoriaFinanciero\IndexCategoriaFinancieroRequest;
use App\Http\Requests\CategoriaFinanciero\StoreCategoriaFinancieroRequest;
use App\Http\Requests\CategoriaFinanciero\UpdateCategoriaFinancieroRequest;
use App\Http\Resources\CategoriaFinancieroResource;
use App\Models\CategoriaFinanciero;
use App\Services\CategoriaFinancieroService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CategoriaFinancieroController extends Controller
{
    public function __construct(
        private readonly CategoriaFinancieroService $categoriaFinancieroService,
    ) {}

    public function index(IndexCategoriaFinancieroRequest $request): AnonymousResourceCollection
    {
        $categorias = $this->categoriaFinancieroService->listar($request->validated());

        return CategoriaFinancieroResource::collection($categorias);
    }

    public function store(StoreCategoriaFinancieroRequest $request): JsonResponse
    {
        try {
            $categoria = $this->categoriaFinancieroService->crear($request->validated(), $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Categoría financiera creada con éxito.',
                'data'    => new CategoriaFinancieroResource($categoria),
            ], 201);
        } catch (CategoriaFinancieroException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function show(CategoriaFinanciero $categoriaFinanciera): JsonResponse
    {
        return response()->json(['success' => true, 'data' => new CategoriaFinancieroResource($categoriaFinanciera)]);
    }

    public function update(UpdateCategoriaFinancieroRequest $request, CategoriaFinanciero $categoriaFinanciera): JsonResponse
    {
        try {
            $categoria = $this->categoriaFinancieroService->actualizar($categoriaFinanciera, $request->validated(), $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Categoría financiera actualizada con éxito.',
                'data'    => new CategoriaFinancieroResource($categoria),
            ]);
        } catch (CategoriaFinancieroException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }

    public function destroy(Request $request, CategoriaFinanciero $categoriaFinanciera): JsonResponse
    {
        try {
            $this->categoriaFinancieroService->eliminar($categoriaFinanciera, $request->user()?->id_usuario);

            return response()->json(['success' => true, 'message' => 'Categoría financiera eliminada con éxito.']);
        } catch (CategoriaFinancieroException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }
}