<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UsuarioResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id_usuario'       => $this->id_usuario,
            'nombre'           => $this->nombre,
            'apellidos'        => $this->apellidos,
            'correo'           => $this->correo,
            'cargo'            => $this->cargo,
            'estado'           => $this->estado?->value,
            'password_changed' => (bool) $this->password_changed,
            'correo_verificado_en' => $this->correo_verificado_en?->toIso8601String(),
            'mfa_enabled'      => (bool) $this->mfa_enabled,
            'bloqueado_hasta'  => $this->bloqueado_hasta?->toIso8601String(),
            'ultimo_acceso'    => $this->ultimo_acceso?->toIso8601String(),
            'creado_en'        => $this->creado_en?->toIso8601String(),
            'actualizado_en'   => $this->actualizado_en?->toIso8601String(),
            'roles'            => $this->whenLoaded('roles', fn () => $this->roles->pluck('nombre'), []),
            'permisos'         => $this->roles->flatMap(function ($rol) {
                return $rol->permisos->map(function ($p) {
                    return [
                        'modulo' => $p->modulo?->nombre,
                        'puede_ver' => $p->puede_ver,
                        'puede_crear' => $p->puede_crear,
                        'puede_editar' => $p->puede_editar,
                        'puede_eliminar' => $p->puede_eliminar,
                        'puede_revertir' => $p->puede_revertir,
                    ];
                });
            })->values(),
        ];
    }
}
