<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\AuditoriaException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auditoria\IndexAuditoriaRequest;
use App\Http\Resources\AuditoriaResource;
use App\Services\AuditoriaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Controlador HTTP para el recurso Auditoria.
 *
 * Responsabilidades ÚNICAS de este controlador:
 *   1. Recibir la petición HTTP validada (FormRequest).
 *   2. Delegar la consulta al AuditoriaService.
 *   3. Retornar la respuesta HTTP apropiada (Resource / JsonResponse).
 */
class AuditoriaController extends Controller
{
    public function __construct(
        private readonly AuditoriaService $auditoriaService
    ) {}

    /**
     * Lista la bitácora de auditoría con filtros y paginación.
     *
     * GET /admin/auditorias
     */
    public function index(IndexAuditoriaRequest $request): AnonymousResourceCollection
    {
        $auditorias = $this->auditoriaService->listar($request->validated());

        return AuditoriaResource::collection($auditorias);
    }

    /**
     * Muestra el detalle específico de un registro de auditoría.
     *
     * GET /admin/auditorias/{id}
     */
    public function show(int $id): JsonResponse
    {
        $auditoria = $this->auditoriaService->obtenerDetalle($id);

        return response()->json([
            'success' => true,
            'data'    => new AuditoriaResource($auditoria),
        ]);
    }

    /**
     * Lista la bitácora de seguridad con filtros y paginación.
     *
     * GET /admin/auditorias-seguridad
     */
    public function indexSeguridad(\Illuminate\Http\Request $request): \Illuminate\Http\Resources\Json\AnonymousResourceCollection
    {
        $auditorias = $this->auditoriaService->listarSeguridad($request->all());

        return \App\Http\Resources\AuditoriaSeguridadResource::collection($auditorias);
    }
}
