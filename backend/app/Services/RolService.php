<?php

namespace App\Services;

use App\Models\Rol;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Exceptions\RolException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Service Layer para el módulo de Roles y Permisos.
 *
 * Centraliza TODA la lógica de negocio:
 *   - CRUD de roles
 *   - Actualización de permisos (upsert inteligente)
 *   - Eliminación segura con validaciones de integridad
 *   - Invalidación de caché Redis tras cada mutación
 *
 * El controlador SOLO coordina la petición HTTP y delega aquí.
 *
 * ─── Estrategia de Caché Redis ────────────────────────────────────────────────
 * Los permisos son el dato MÁS leído de toda la aplicación: cada request
 * autenticado ejecuta hasPermission() → loadMissing('roles.permisos.modulo').
 * Sin caché: 3 queries por request × N usuarios concurrentes = carga crítica en BD.
 *
 * Clave de caché: "rol_permisos:{id_rol}"
 *   - Se genera al primer acceso (lazy) o al crear/modificar el rol.
 *   - Se invalida SIEMPRE que se modifican los permisos del rol.
 *   - TTL: 24h (los permisos cambian infrecuentemente y solo por admins).
 *
 * Clave de caché: "todos_roles"
 *   - Lista completa de roles para el endpoint index (GET /roles).
 *   - Se invalida al crear o eliminar un rol.
 *   - TTL: 1h.
 */
class RolService
{
    /** TTL para caché de permisos de un rol específico (24 horas). */
    private const CACHE_PERMISOS_TTL = 86400;

    /** TTL para caché del listado de todos los roles (1 hora). */
    private const CACHE_ROLES_TTL = 3600;

    /** Prefijo de clave para permisos de un rol. */
    public const CACHE_KEY_ROL_PERMISOS = 'rol_permisos:';
    public const CACHE_KEY_ROL_DETALLE  = 'rol_detalle:';

    /** Clave para el listado completo de roles. */
    private const CACHE_KEY_TODOS_ROLES = 'todos_roles';

    /**
     * Lista todos los roles con sus permisos y módulos.
     * Cacheado en Redis para evitar lecturas repetidas en BD.
     *
     * @return Collection<int, Rol>
     */
    public function listarRoles(): Collection
    {
        return Cache::remember(
            self::CACHE_KEY_TODOS_ROLES,
            self::CACHE_ROLES_TTL,
            fn () => Rol::with('permisos.modulo')
                ->orderBy('nombre', 'asc')
                ->get()
        );
    }

    /**
     * Obtiene un rol con sus permisos y módulos.
     * Cacheado individualmente por ID de rol.
     *
     * @throws RolException
     */
    public function obtenerRol(int $idRol): Rol
    {
        $rol = Cache::remember(
            self::CACHE_KEY_ROL_DETALLE . $idRol,
            self::CACHE_PERMISOS_TTL,
            fn () => Rol::with('permisos.modulo')->find($idRol)
        );

        if (! $rol) {
            throw new RolException('Rol no encontrado.');
        }

        return $rol;
    }

    /**
     * Crea un nuevo rol con permisos iniciales deny-by-default para todos los módulos.
     *
     * @param array<string, mixed> $datos   Datos validados de StoreRolRequest
     * @param int                  $idUsuario
     *
     * @throws RolException
     */
    public function crearRol(array $datos, int $idUsuario): Rol
    {
        return DB::transaction(function () use ($datos, $idUsuario): Rol {
            $rol = Rol::create([
                'nombre'      => trim($datos['nombre']),
                'descripcion' => isset($datos['descripcion'])
                    ? trim($datos['descripcion'])
                    : null,
            ]);

            // Inicializa permisos deny-by-default para todos los módulos existentes.
            // Usa insert() masivo (1 query) en lugar de N inserts individuales.
            $modulos = Modulo::all();
            $permisosIniciales = $modulos->map(fn ($modulo) => [
                'id_rol'         => $rol->id_rol,
                'id_modulo'      => $modulo->id_modulo,
                'puede_ver'      => false,
                'puede_crear'    => false,
                'puede_editar'   => false,
                'puede_eliminar' => false,
                'puede_revertir' => false,
            ])->toArray();

            if (! empty($permisosIniciales)) {
                PermisoRolModulo::insert($permisosIniciales);
            }

            Log::info('Rol creado', [
                'rol_id'     => $rol->id_rol,
                'nombre'     => $rol->nombre,
                'creado_por' => $idUsuario,
            ]);

            // Invalida el listado de roles en caché
            Cache::forget(self::CACHE_KEY_TODOS_ROLES);

            return $rol->load('permisos.modulo');
        });
    }

    /**
     * Actualiza los permisos de un rol para los módulos indicados.
     * Upsert inteligente: crea si no existe, actualiza si ya existe.
     * Invalida la caché del rol afectado y la de todos los usuarios con ese rol.
     *
     * @param array<string, mixed> $datos      Datos validados de UpdatePermisosRequest
     * @param int                  $idUsuario
     *
     * @throws RolException
     */
    public function actualizarPermisos(Rol $rol, array $datos, int $idUsuario): Rol
    {
        return DB::transaction(function () use ($rol, $datos, $idUsuario): Rol {
            foreach ($datos['permisos'] as $item) {
                PermisoRolModulo::updateOrCreate(
                    [
                        'id_rol'    => $rol->id_rol,
                        'id_modulo' => $item['id_modulo'],
                    ],
                    [
                        'puede_ver'      => (bool) $item['puede_ver'],
                        'puede_crear'    => (bool) $item['puede_crear'],
                        'puede_editar'   => (bool) $item['puede_editar'],
                        'puede_eliminar' => (bool) $item['puede_eliminar'],
                        'puede_revertir' => (bool) ($item['puede_revertir'] ?? false),
                    ]
                );
            }

            $modulosActualizados = collect($datos['permisos'])->pluck('id_modulo')->toArray();

            Log::info('Permisos de rol actualizados', [
                'rol_id'               => $rol->id_rol,
                'rol_nombre'           => $rol->nombre,
                'modulos_actualizados' => $modulosActualizados,
                'actualizado_por'      => $idUsuario,
            ]);

            // ─── Invalidación de caché Redis ───────────────────────────────────
            // Invalida la caché de permisos de este rol.
            // TODOS los usuarios con este rol verán los nuevos permisos en el
            // siguiente request (hasPermission() recargará desde BD y re-cacheará).
            Cache::forget(self::CACHE_KEY_ROL_PERMISOS . $rol->id_rol);
            Cache::forget(self::CACHE_KEY_ROL_DETALLE . $rol->id_rol);
            Cache::forget(self::CACHE_KEY_TODOS_ROLES);

            return $rol->load('permisos.modulo');
        });
    }

    /**
     * Elimina un rol verificando restricciones de integridad.
     *
     * @throws RolException
     */
    public function eliminarRol(Rol $rol, int $idUsuario): void
    {
        DB::transaction(function () use ($rol, $idUsuario): void {
            // Regla de negocio: no eliminar si tiene usuarios asignados
            if ($rol->usuarios()->exists()) {
                throw new RolException(
                    'No se puede eliminar: hay usuarios con este rol asignado. Reasígnalos primero.'
                );
            }

            $rolId   = $rol->id_rol;
            $nombre  = $rol->nombre;

            // Elimina permisos asociados antes de eliminar el rol
            $rol->permisos()->delete();
            $rol->delete();

            Log::info('Rol eliminado', [
                'rol_id'        => $rolId,
                'nombre'        => $nombre,
                'eliminado_por' => $idUsuario,
            ]);

            // Invalida caché del rol eliminado y el listado
            Cache::forget(self::CACHE_KEY_ROL_PERMISOS . $rolId);
            Cache::forget(self::CACHE_KEY_ROL_DETALLE . $rolId);
            Cache::forget(self::CACHE_KEY_TODOS_ROLES);
        });
    }

    /**
     * Verifica si el usuario autenticado tiene el rol que intenta modificar.
     * Regla de negocio: un usuario no puede revocarse a sí mismo el acceso a RolesPermisos.
     *
     * @throws RolException
     */
    public function verificarAutoRevocacion(Rol $rol, int $idUsuarioActual, array $permisos): void
    {
        $usuarioTieneEsteRol = $rol->usuarios()
            ->where('id_usuario', $idUsuarioActual)
            ->exists();

        if (! $usuarioTieneEsteRol) {
            return;
        }

        $moduloRoles = Modulo::where('nombre', 'RolesPermisos')->first();
        if (! $moduloRoles) {
            return;
        }

        foreach ($permisos as $item) {
            if (
                (int) $item['id_modulo'] === $moduloRoles->id_modulo
                && ! $item['puede_editar']
            ) {
                throw new RolException(
                    'No puedes revocarte a ti mismo el permiso de gestión de roles.'
                );
            }
        }
    }
}
