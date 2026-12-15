<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\MetodoPagoException;
use App\Http\Controllers\Controller;
use App\Http\Requests\MetodoPago\StoreMetodoPagoRequest;
use App\Http\Requests\MetodoPago\UpdateMetodoPagoRequest;
use App\Http\Resources\MetodoPagoResource;
use App\Models\MetodoPago;
use App\Services\MetodoPagoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class MetodoPagoController extends Controller
{
    public function __construct(
        private readonly MetodoPagoService $metodoPagoService,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $metodos = $this->metodoPagoService->listar($request->input('buscar'));

        return MetodoPagoResource::collection($metodos);
    }

    public function store(StoreMetodoPagoRequest $request): JsonResponse
    {
        try {
            $metodo = $this->metodoPagoService->crear($request->nombre, $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Método de pago registrado con éxito.',
                'data'    => new MetodoPagoResource($metodo),
            ], 201);
        } catch (MetodoPagoException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function show(MetodoPago $metodo): JsonResponse
    {
        return response()->json(['success' => true, 'data' => new MetodoPagoResource($metodo)]);
    }

    public function update(UpdateMetodoPagoRequest $request, MetodoPago $metodo): JsonResponse
    {
        try {
            $metodo = $this->metodoPagoService->actualizar($metodo, $request->nombre, $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Método de pago actualizado con éxito.',
                'data'    => new MetodoPagoResource($metodo),
            ]);
        } catch (MetodoPagoException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function destroy(Request $request, MetodoPago $metodo): JsonResponse
    {
        try {
            $this->metodoPagoService->eliminar($metodo, $request->user()?->id_usuario);

            return response()->json(['success' => true, 'message' => 'Método de pago eliminado con éxito.']);
        } catch (MetodoPagoException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 409);
        }
    }
}