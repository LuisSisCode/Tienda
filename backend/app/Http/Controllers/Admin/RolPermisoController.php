<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\RolException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Rol\StoreRolRequest;
use App\Http\Requests\Rol\UpdatePermisosRequest;
use App\Http\Resources\RolResource;
use App\Models\Rol;
use App\Services\RolService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Controlador HTTP para el recurso Rol y sus Permisos.
 *
 * Responsabilidades ÚNICAS de este controlador:
 *   1. Recibir la petición HTTP validada (FormRequest).
 *   2. Delegar la lógica al RolService.
 *   3. Retornar la respuesta HTTP apropiada.
 *
 * NO contiene lógica de negocio, NO accede a la BD directamente,
 * NO gestiona transacciones, NO gestiona caché.
 */
class RolPermisoController extends Controller
{
    public function __construct(
        private readonly RolService $rolService,
    ) {}

    /**
     * Lista todos los roles con sus permisos y módulos.
     * Resultado servido desde caché Redis (TTL: 1h).
     *
     * GET /admin/roles
     */
    public function getRoles(): AnonymousResourceCollection
    {
        $roles = $this->rolService->listarRoles();

        return RolResource::collection($roles);
    }

    /**
     * Muestra un rol específico con sus permisos.
     * Resultado servido desde caché Redis (TTL: 24h).
     *
     * GET /admin/roles/{rol}
     */
    public function show(Rol $rol): JsonResponse
    {
        $rol = $this->rolService->obtenerRol($rol->id_rol);

        return response()->json([
            'success' => true,
            'data'    => new RolResource($rol),
        ]);
    }

    /**
     * Crea un nuevo rol con permisos deny-by-default.
     * Invalida la caché Redis del listado de roles.
     *
     * POST /admin/roles
     */
    public function storeRol(StoreRolRequest $request): JsonResponse
    {
        $idUsuario = $request->user()->id_usuario;

        try {
            $rol = $this->rolService->crearRol($request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Rol creado con éxito.',
                'data'    => new RolResource($rol),
            ], 201);
        } catch (RolException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
        // Cualquier otro \Throwable sube al Handler global → 500 genérico.
    }

    /**
     * Actualiza los permisos de un rol.
     * Invalida la caché Redis del rol afectado.
     *
     * PUT /admin/roles/{rol}/permisos
     */
    public function updatePermisos(UpdatePermisosRequest $request, Rol $rol): JsonResponse
    {
        $idUsuario = $request->user()->id_usuario;

        try {
            // Regla de negocio: verificar auto-revocación de permisos
            $this->rolService->verificarAutoRevocacion(
                $rol,
                $idUsuario,
                $request->validated()['permisos'],
            );

            $rol = $this->rolService->actualizarPermisos($rol, $request->validated(), $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Permisos actualizados con éxito.',
                'data'    => new RolResource($rol),
            ]);
        } catch (RolException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Elimina un rol del sistema.
     * Invalida la caché Redis del rol eliminado.
     *
     * DELETE /admin/roles/{rol}
     */
    public function destroy(Rol $rol): JsonResponse
    {
        $idUsuario = auth()->user()->id_usuario;

        // Regla de negocio: un usuario no puede eliminar su propio rol activo.
        // Se verifica en el controlador porque requiere el contexto del usuario autenticado
        // y NO pertenece al dominio puro (es una regla de seguridad de sesión).
        if ($rol->usuarios()->where('id_usuario', $idUsuario)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'No puedes eliminar un rol que tienes asignado actualmente.',
            ], 422);
        }

        try {
            $this->rolService->eliminarRol($rol, $idUsuario);

            return response()->json([
                'success' => true,
                'message' => 'Rol eliminado con éxito.',
            ]);
        } catch (RolException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 409);
        }
    }
}