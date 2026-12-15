<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ClienteException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Cliente\IndexClienteRequest;
use App\Http\Requests\Cliente\StoreClienteRequest;
use App\Http\Requests\Cliente\UpdateClienteRequest;
use App\Http\Resources\ClienteResource;
use App\Services\ClienteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class ClienteController extends Controller
{
    public function __construct(
        private readonly ClienteService $clienteService
    ) {}

    /**
     * Lista todos los clientes con paginación y búsqueda.
     *
     * GET /admin/clientes
     */
    public function index(IndexClienteRequest $request): AnonymousResourceCollection
    {
        $clientes = $this->clienteService->listar($request->validated());

        return ClienteResource::collection($clientes);
    }

    /**
     * Crea un nuevo cliente.
     *
     * POST /admin/clientes
     */
    public function store(StoreClienteRequest $request): JsonResponse
    {
        try {
            $cliente = $this->clienteService->registrarCliente($request->validated(), $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Cliente registrado con éxito.',
                'data'    => new ClienteResource($cliente),
            ], 201);

        } catch (ClienteException $e) {
            Log::warning('Regla de negocio violada al registrar cliente', ['error' => $e->getMessage()]);
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Muestra un cliente específico.
     *
     * GET /admin/clientes/{id}
     */
    public function show(int $id): JsonResponse
    {
        $cliente = $this->clienteService->obtenerDetalle($id);

        return response()->json([
            'success' => true,
            'data'    => new ClienteResource($cliente),
        ]);
    }

    /**
     * Actualiza los datos de un cliente existente.
     *
     * PUT /admin/clientes/{id}
     */
    public function update(UpdateClienteRequest $request, int $id): JsonResponse
    {
        try {
            $cliente = $this->clienteService->actualizarCliente($id, $request->validated(), $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Cliente actualizado con éxito.',
                'data'    => new ClienteResource($cliente),
            ]);

        } catch (ClienteException $e) {
            Log::warning('Regla de negocio violada al actualizar cliente', [
                'cliente_id' => $id,
                'error'      => $e->getMessage()
            ]);
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Elimina un cliente del sistema.
     * No se puede eliminar si tiene alquileres activos o ventas asociadas.
     *
     * DELETE /admin/clientes/{id}
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        try {
            $this->clienteService->eliminarCliente($id, $request->user()?->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Cliente desactivado con éxito.',
            ]);

        } catch (ClienteException $e) {
            Log::warning('Conflicto al desactivar cliente', [
                'cliente_id' => $id,
                'error'      => $e->getMessage()
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 409); // 409 Conflict
        }
    }

    /**
     * Reactiva lógicamente un cliente (activo = true).
     *
     * PATCH /admin/clientes/{id}/activar
     */
    public function activar(Request $request, int $id): JsonResponse
    {
        $this->clienteService->activarCliente($id, $request->user()?->id_usuario);

        return response()->json([
            'success' => true,
            'message' => 'Cliente reactivado con éxito.',
        ]);
    }
}
