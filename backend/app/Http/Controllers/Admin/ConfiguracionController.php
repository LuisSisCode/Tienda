<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ConfiguracionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Configuracion\UpdateConfiguracionRequest;
use App\Http\Resources\ConfiguracionResource;
use App\Services\ConfiguracionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class ConfiguracionController extends Controller
{
    public function __construct(
        private readonly ConfiguracionService $configuracionService
    ) {}

    /**
     * Lista todas las configuraciones del sistema.
     *
     * GET /admin/configuraciones
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $configuraciones = $this->configuracionService->listar();

        return ConfiguracionResource::collection($configuraciones);
    }

    /**
     * Obtiene una configuración específica por su clave única.
     *
     * GET /admin/configuraciones/{clave}
     */
    public function show(string $clave): JsonResponse
    {
        $configuracion = $this->configuracionService->obtenerPorClave($clave);

        return response()->json([
            'success' => true,
            'data'    => new ConfiguracionResource($configuracion),
        ]);
    }

    /**
     * Actualiza el valor de una configuración y audita quién realizó el cambio.
     *
     * PUT /admin/configuraciones/{clave}
     */
    public function update(UpdateConfiguracionRequest $request, string $clave): JsonResponse
    {
        try {
            $configuracion = $this->configuracionService->actualizarConfiguracion(
                $clave,
                $request->valor,
                $request->user()?->id_usuario
            );

            return response()->json([
                'success' => true,
                'message' => 'Configuración actualizada con éxito.',
                'data'    => new ConfiguracionResource($configuracion),
            ]);

        } catch (ConfiguracionException $e) {
            Log::warning('Regla de negocio violada al actualizar configuración', [
                'clave' => $clave,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
