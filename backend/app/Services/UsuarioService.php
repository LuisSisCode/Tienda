<?php

namespace App\Services;

use App\Enums\EstadoUsuario;
use App\Events\Security\SecurityEvent;
use App\Exceptions\RolInvalidoException;
use App\Exceptions\UsuarioException;
use App\Models\Rol;
use App\Models\Usuario;
use App\Services\Auth\GenerateSecurePasswordService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class UsuarioService
{
    private const MAX_PER_PAGE = 100;

    public function __construct(
        private readonly GenerateSecurePasswordService $passwordService,
    ) {}

    /**
     * Lista usuarios aplicando filtros validados, con paginación acotada.
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $query = Usuario::with('roles');

        if (!empty($filtros['estado'])) {
            $estadoEnum = EstadoUsuario::tryFrom($filtros['estado']);
            if ($estadoEnum) {
                $query->where('estado', $estadoEnum->value);
            }
        }

        if (!empty($filtros['buscar'])) {
            $term = $filtros['buscar'];
            $query->where(function ($q) use ($term) {
                $q->where('nombre', 'ILIKE', "%{$term}%")
                  ->orWhere('apellidos', 'ILIKE', "%{$term}%")
                  ->orWhere('correo', 'ILIKE', "%{$term}%");
            });
        }

        $allowedSorts = ['nombre', 'apellidos', 'correo', 'creado_en', 'estado'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'creado_en';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), self::MAX_PER_PAGE));

        return $query->orderBy($sortBy, $sortDir)->paginate($perPage);
    }

    public function obtenerDetalle(Usuario $usuario): Usuario
    {
        return $usuario->loadMissing('roles');
    }

    /**
     * Resuelve el nombre de rol a asignar en la creación de un usuario.
     * Ya no hace fallback silencioso: si se pidió un rol explícito y no existe,
     * lanza excepción en vez de crear el usuario con un rol distinto al pedido.
     *
     * @throws RolInvalidoException
     */
    public function resolverNombreRolInicial(?array $rolesIds): string
    {
        if (empty($rolesIds)) {
            return 'Encargado';
        }

        if (count($rolesIds) > 1) {
            throw new RolInvalidoException('Solo se puede asignar un rol al crear un usuario.');
        }

        $rol = Rol::find($rolesIds[0]);
        if (!$rol) {
            throw new RolInvalidoException('El rol seleccionado no existe.');
        }

        return $rol->nombre;
    }

    /**
     * Actualiza datos de un usuario, incluyendo estado y roles.
     *
     * @throws UsuarioException
     */
    public function actualizar(Usuario $usuario, array $datos, Usuario $usuarioAutenticado, bool $puedeAsignarRoles): Usuario
    {
        if (
            $usuarioAutenticado->id_usuario === $usuario->id_usuario
            && isset($datos['estado'])
            && $datos['estado'] === EstadoUsuario::INACTIVO->value
        ) {
            throw new UsuarioException('No puedes desactivar tu propia cuenta.');
        }

        if (isset($datos['estado']) && $datos['estado'] === EstadoUsuario::INACTIVO->value) {
            $this->verificarUltimoAdministradorActivo($usuario);
        }

        if (isset($datos['roles'])) {
            if (!$puedeAsignarRoles) {
                throw new UsuarioException('No tienes permiso para modificar los roles de un usuario.');
            }
            $adminRol = Rol::where('nombre', 'ILIKE', 'administrador')->first();
            $perdiendoRolAdmin = $adminRol && !in_array($adminRol->id_rol, array_map('intval', $datos['roles']));
            if ($perdiendoRolAdmin) {
                $this->verificarUltimoAdministradorActivo($usuario);
            }
        }

        return DB::transaction(function () use ($usuario, $datos, $usuarioAutenticado) {
            $datosActualizar = array_intersect_key($datos, array_flip(['nombre', 'apellidos', 'cargo', 'estado', 'correo']));

            if (isset($datosActualizar['nombre']) || isset($datosActualizar['apellidos'])) {
                $nom = $datosActualizar['nombre'] ?? $usuario->nombre;
                $ape = $datosActualizar['apellidos'] ?? $usuario->apellidos;
                $datosActualizar['nombre_completo'] = trim("{$nom} {$ape}");
            }

            if (isset($datosActualizar['correo'])) {
                $datosActualizar['correo'] = strtolower(trim($datosActualizar['correo']));
            }

            $usuario->update($datosActualizar);

            if (isset($datos['estado']) && $datos['estado'] === EstadoUsuario::INACTIVO->value) {
                $usuario->tokens()->delete();

                event(new SecurityEvent(
                    evento: 'USER_DEACTIVATED',
                    actorId: $usuarioAutenticado->id_usuario,
                    afectadoId: $usuario->id_usuario
                ));
            }

            if (isset($datos['roles'])) {
                $usuario->roles()->sync($datos['roles']);
            }

            return $usuario->load('roles');
        });
    }

    /**
     * Restablece la contraseña de un usuario (generada automáticamente o establecida por el administrador).
     *
     * @return array{correo: string, password_temporal: string, exige_cambio: bool}
     */
    public function resetearPassword(
        Usuario $usuario,
        Usuario $usuarioAutenticado,
        ?string $nuevaContrasena = null,
        bool $exigirCambio = false
    ): array {
        $passwordToSet = !empty($nuevaContrasena) ? $nuevaContrasena : $this->passwordService->generate(14);

        DB::transaction(function () use ($usuario, $passwordToSet, $usuarioAutenticado, $exigirCambio) {
            $nuevoHash = Hash::make($passwordToSet);

            $usuario->contrasena = $nuevoHash;
            $usuario->password_changed = !$exigirCambio;
            $usuario->mfa_enabled = false;
            $usuario->google2fa_secret = null;
            $usuario->bloqueado_hasta = null;
            $usuario->intentos_fallidos = 0;
            $usuario->tokens()->delete();
            $usuario->save();

            DB::table('historial_passwords')->insert([
                'id_usuario'    => $usuario->id_usuario,
                'password_hash' => $nuevoHash,
                'creado_en'     => now(),
            ]);

            event(new SecurityEvent(
                evento: 'PASSWORD_RESET',
                actorId: $usuarioAutenticado->id_usuario,
                afectadoId: $usuario->id_usuario,
                metadatos: ['correo' => $usuario->correo, 'exigir_cambio' => $exigirCambio]
            ));
        });

        return [
            'correo'            => $usuario->correo,
            'password_temporal' => $passwordToSet,
            'exige_cambio'      => $exigirCambio,
        ];
    }

    /**
     * Elimina un usuario. Lanza UsuarioException si tiene historial asociado
     * (ventas, movimientos, etc.) que impide el borrado físico por FK.
     *
     * @throws UsuarioException
     */
    public function eliminar(Usuario $usuario, Usuario $usuarioAutenticado): void
    {
        if ($usuarioAutenticado->id_usuario === $usuario->id_usuario) {
            throw new UsuarioException('No puedes eliminar tu propia cuenta.');
        }

        $this->verificarUltimoAdministradorActivo($usuario);

        DB::transaction(function () use ($usuario, $usuarioAutenticado) {
            $usuario->estado = EstadoUsuario::INACTIVO;
            $usuario->save();

            $usuario->tokens()->delete();

            event(new SecurityEvent(
                evento: 'USER_DEACTIVATED',
                actorId: $usuarioAutenticado->id_usuario,
                afectadoId: $usuario->id_usuario
            ));
        });
    }

    /**
     * Reactiva lógicamente un usuario (estado = ACTIVO).
     */
    public function activar(Usuario $usuario, Usuario $usuarioAutenticado): void
    {
        DB::transaction(function () use ($usuario, $usuarioAutenticado) {
            $usuario->estado = EstadoUsuario::ACTIVO;
            $usuario->save();

            event(new SecurityEvent(
                evento: 'USER_ACTIVATED',
                actorId: $usuarioAutenticado->id_usuario,
                afectadoId: $usuario->id_usuario
            ));
        });
    }

    public function unlock(Usuario $usuario, Usuario $usuarioAutenticado): void
    {
        $usuario->update([
            'intentos_fallidos' => 0,
            'bloqueado_hasta' => null,
        ]);

        event(new SecurityEvent(
            evento: 'USER_UNLOCKED',
            actorId: $usuarioAutenticado->id_usuario,
            afectadoId: $usuario->id_usuario,
            metadatos: ['correo' => $usuario->correo]
        ));
    }

    /**
     * Activa y marca manualmente como verificado el correo de un usuario por un Administrador.
     */
    public function activarManualmente(Usuario $usuario, Usuario $usuarioAutenticado): Usuario
    {
        if (!$usuarioAutenticado->esAdministrador()) {
            throw new UsuarioException('Solo los administradores pueden activar manualmente cuentas de usuario.');
        }

        DB::transaction(function () use ($usuario, $usuarioAutenticado) {
            $usuario->estado = EstadoUsuario::ACTIVO;
            $usuario->correo_verificado_en = now();
            $usuario->codigo_verificacion = null;
            $usuario->intentos_fallidos = 0;
            $usuario->bloqueado_hasta = null;
            $usuario->save();

            event(new SecurityEvent(
                evento: 'USER_MANUALLY_ACTIVATED',
                actorId: $usuarioAutenticado->id_usuario,
                afectadoId: $usuario->id_usuario,
                metadatos: ['correo' => $usuario->correo]
            ));
        });

        return $usuario->load('roles');
    }

    private function verificarUltimoAdministradorActivo(Usuario $usuario): void
    {
        if (!$usuario->esAdministrador() || $usuario->estado !== EstadoUsuario::ACTIVO) {
            return;
        }

        $adminsActivosCount = Usuario::where('estado', EstadoUsuario::ACTIVO)
            ->whereHas('roles', function ($q) {
                $q->where('nombre', 'ILIKE', 'administrador');
            })
            ->count();

        if ($adminsActivosCount <= 1) {
            throw UsuarioException::ultimoAdministrador();
        }
    }
}