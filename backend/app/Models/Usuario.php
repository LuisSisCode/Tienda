<?php

namespace App\Models;

use App\Enums\EstadoUsuario;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use App\Services\RolService;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\HasApiTokens;

class Usuario extends Authenticatable
{
    use HasApiTokens, Notifiable, HasCustomTimestamps, Auditable;

    protected $table = 'usuarios';
    protected $primaryKey = 'id_usuario';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = 'actualizado_en';

    protected $fillable = [
        'nombre',
        'apellidos',
        'correo',
        'contrasena',
        'estado',
        'ultimo_acceso',
        'password_changed',
        'mfa_enabled',
        'google2fa_secret',
        'intentos_fallidos',
        'bloqueado_hasta',
        'cargo',
        'codigo_verificacion',
        'correo_verificado_en',
    ];

    protected $hidden = [
        'contrasena',
        'google2fa_secret',
    ];

    protected $casts = [
        'estado' => EstadoUsuario::class,
        'ultimo_acceso' => 'datetime',
        'creado_en' => 'datetime',
        'actualizado_en' => 'datetime',
        'password_changed' => 'boolean',
        'mfa_enabled' => 'boolean',
        'google2fa_secret' => 'encrypted',
        'intentos_fallidos' => 'integer',
        'bloqueado_hasta' => 'datetime',
        'correo_verificado_en' => 'datetime',
    ];

    public function getNombreCompletoAttribute()
    {
        return trim("{$this->nombre} {$this->apellidos}");
    }

    public function historialPasswords()
    {
        return $this->hasMany(HistorialPassword::class, 'id_usuario', 'id_usuario');
    }

    public function esAdministrador(): bool
    {
        if ($this->relationLoaded('roles') && $this->roles->isNotEmpty()) {
            return $this->roles->contains(fn ($rol) => strcasecmp($rol->nombre, 'administrador') === 0);
        }
        return $this->roles()->whereRaw('LOWER(nombre) = ?', ['administrador'])->exists();
    }

    public function esEncargado(): bool
    {
        if ($this->relationLoaded('roles') && $this->roles->isNotEmpty()) {
            return $this->roles->contains(fn ($rol) => strcasecmp($rol->nombre, 'encargado') === 0);
        }
        return $this->roles()->whereRaw('LOWER(nombre) = ?', ['encargado'])->exists();
    }

    public function getAuthPasswordName()
    {
        return 'contrasena';
    }

    public function getAuthPassword()
    {
        return $this->contrasena;
    }

    public function roles()
    {
        return $this->belongsToMany(Rol::class, 'usuario_rol', 'id_usuario', 'id_rol');
    }

    public function dispositivosConfiables()
    {
        return $this->hasMany(DispositivoConfiable::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Normaliza nombres de módulos eliminando tildes y caracteres especiales.
     */
    public static function normalizeModuleName(string $name): string
    {
        $clean = str_replace(
            ['á', 'é', 'í', 'ó', 'ú', 'Á', 'É', 'Í', 'Ó', 'Ú', 'ñ', 'Ñ'],
            ['a', 'e', 'i', 'o', 'u', 'A', 'E', 'I', 'O', 'U', 'n', 'N'],
            $name
        );
        $normalized = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $clean));

        if ($normalized === 'rolespermisos' || $normalized === 'roles') {
            return 'usuarios';
        }

        return $normalized;
    }

    /**
     * Verifica si el usuario tiene un permiso específico en un módulo.
     */
    public function hasPermission(string $moduloNombre, string $permiso): bool
    {
        if ($this->esAdministrador()) {
            return true;
        }

        // Carga roles sin sus permisos (solo para obtener IDs)
        $this->loadMissing('roles');

        $moduloBuscado = self::normalizeModuleName($moduloNombre);

        foreach ($this->roles as $rol) {
            // Obtiene el mapa de permisos del rol desde Redis (o BD si cold-start)
            $permisos = Cache::remember(
                RolService::CACHE_KEY_ROL_PERMISOS . $rol->id_rol,
                86400, // 24h — consistente con RolService::CACHE_PERMISOS_TTL
                function () use ($rol) {
                    $map = [];
                    $rol->load('permisos.modulo');
                    foreach ($rol->permisos as $p) {
                        $nombre = $p->modulo?->nombre;
                        if (! $nombre) {
                            continue;
                        }
                        $permData = [
                            'puede_ver'      => (bool) $p->puede_ver,
                            'puede_crear'    => (bool) $p->puede_crear,
                            'puede_editar'   => (bool) $p->puede_editar,
                            'puede_eliminar' => (bool) $p->puede_eliminar,
                            'puede_revertir' => (bool) $p->puede_revertir,
                        ];
                        $map[$nombre] = $permData;
                        $map[self::normalizeModuleName($nombre)] = $permData;
                    }

                    return $map;
                }
            );

            if (($permisos[$moduloNombre][$permiso] ?? false) === true || ($permisos[$moduloBuscado][$permiso] ?? false) === true) {
                return true;
            }
        }

        return false;
    }
}