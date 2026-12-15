<?php

namespace App\Http\Controllers\Admin;

use Illuminate\Support\Facades\Gate;
use App\Domain\Auth\DTOs\RegistroUsuarioDTO;
use App\Domain\Auth\ValueObjects\CorreoCorporativo;
use App\Exceptions\UsuarioException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Usuario\IndexUsuarioRequest;
use App\Http\Requests\Usuario\StoreUsuarioRequest;
use App\Http\Requests\Usuario\UpdateUsuarioRequest;
use App\Http\Resources\UsuarioResource;
use App\Models\Usuario;
use App\Services\Auth\CreateUserService;
use App\Services\UsuarioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class UsuarioController extends Controller
{
    public function __construct(
        private readonly CreateUserService $createUserService,
        private readonly UsuarioService $usuarioService,
    ) {}

    /**
     * GET /admin/usuarios
     */
    public function index(IndexUsuarioRequest $request): AnonymousResourceCollection
    {
        $usuarios = $this->usuarioService->listar($request->validated());

        return UsuarioResource::collection($usuarios);
    }

    /**
     * POST /admin/usuarios
     */
    public function store(StoreUsuarioRequest $request): JsonResponse
    {
        if ($request->filled('roles')) {
            $this->authorize('assignRoles', Usuario::class);
        }

        try {
            $rolName = $this->usuarioService->resolverNombreRolInicial($request->input('roles'));

            $dto = new RegistroUsuarioDTO(
                nombre: $request->nombre,
                apellidos: $request->apellidos,
                cargo: $request->cargo,
                rol: $rolName,
                correo: new CorreoCorporativo($request->correo)
            );

            $result = $this->createUserService->execute($dto, $request->user()->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Usuario registrado con éxito. Copie la contraseña temporal, solo se mostrará esta vez.',
                'data' => [
                    'id_usuario'          => $result['id_usuario'],
                    'correo'              => $result['correo'],
                    'contrasena_temporal' => $result['password_temporal'],
                ],
            ], 201);

        } catch (UsuarioException $e) {
            Log::warning('Regla de negocio violada al crear usuario', [
                'error'      => $e->getMessage(),
                'creado_por' => $request->user()?->id_usuario,
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * GET /admin/usuarios/{usuario}
     */
    public function show(Usuario $usuario): JsonResponse
    {
        $usuario = $this->usuarioService->obtenerDetalle($usuario);

        return response()->json([
            'success' => true,
            'data'    => new UsuarioResource($usuario),
        ]);
    }

    /**
     * PUT /admin/usuarios/{usuario}
     */
    public function update(UpdateUsuarioRequest $request, Usuario $usuario): JsonResponse
    {
        $usuarioAutenticado = $request->user();

        try {
            $usuario = $this->usuarioService->actualizar(
                $usuario,
                $request->validated(),
                $usuarioAutenticado,
                Gate::forUser($usuarioAutenticado)->allows('assignRoles', Usuario::class)
            );

            Log::info('Usuario actualizado', [
                'usuario_id'      => $usuario->id_usuario,
                'campos_editados' => array_keys($request->validated()),
                'actualizado_por' => $usuarioAutenticado->id_usuario,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Usuario actualizado con éxito.',
                'data'    => new UsuarioResource($usuario),
            ]);

        } catch (UsuarioException $e) {
            $status = str_contains($e->getMessage(), 'permiso') ? 403 : 422;

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $status);
        }
    }

    /**
     * POST /admin/usuarios/{usuario}/reset-password
     */
    public function resetPassword(Usuario $usuario, \Illuminate\Http\Request $request): JsonResponse
    {
        $this->authorize('resetPassword', $usuario);

        $nuevaContrasena = $request->input('nueva_contrasena');
        $exigirCambio = (bool) $request->input('exigir_cambio', false);

        if (!empty($nuevaContrasena)) {
            $request->validate([
                'nueva_contrasena' => 'string|min:12|max:128',
            ]);
        }

        $resultado = $this->usuarioService->resetearPassword(
            $usuario,
            $request->user(),
            $nuevaContrasena,
            $exigirCambio
        );

        return response()->json([
            'success' => true,
            'message' => 'Contraseña restablecida con éxito.',
            'data'    => $resultado,
        ]);
    }

    /**
     * POST /admin/usuarios/{usuario}/unlock
     */
    public function unlock(Usuario $usuario, \Illuminate\Http\Request $request): JsonResponse
    {
        $this->authorize('unlock', $usuario);

        $this->usuarioService->unlock($usuario, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Cuenta desbloqueada con éxito.',
        ]);
    }

    /**
     * POST /admin/usuarios/{usuario}/activar-manual
     */
    public function activarManualmente(Usuario $usuario, \Illuminate\Http\Request $request): JsonResponse
    {
        $this->authorize('activarManual', $usuario);

        try {
            $usuarioActivado = $this->usuarioService->activarManualmente($usuario, $request->user());

            return response()->json([
                'success' => true,
                'message' => 'Usuario y correo activados exitosamente.',
                'data'    => new UsuarioResource($usuarioActivado),
            ]);
        } catch (UsuarioException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * DELETE /admin/usuarios/{usuario}
     */
    public function destroy(Usuario $usuario, \Illuminate\Http\Request $request): JsonResponse
    {
        try {
            $this->usuarioService->eliminar($usuario, $request->user());

            return response()->json([
                'success' => true,
                'message' => 'Usuario desactivado correctamente.',
            ]);

        } catch (UsuarioException $e) {
            $status = str_contains($e->getMessage(), 'propia cuenta') ? 422 : 409;

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $status);
        }
    }

    /**
     * PATCH /admin/usuarios/{usuario}/activar
     */
    public function activar(Usuario $usuario, \Illuminate\Http\Request $request): JsonResponse
    {
        $this->usuarioService->activar($usuario, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Usuario reactivado correctamente.',
        ]);
    }
}