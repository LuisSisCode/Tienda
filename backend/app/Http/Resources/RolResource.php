<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RolResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     * Expone el rol con sus permisos agrupados por módulo de forma limpia.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id_rol,
            'nombre'      => $this->nombre,
            'descripcion' => $this->descripcion,
            'permisos'    => $this->whenLoaded('permisos', function () {
                return $this->permisos->map(fn ($permiso) => [
                    'id'              => $permiso->id_permiso,
                    'modulo'          => $permiso->relationLoaded('modulo') && $permiso->modulo
                        ? [
                            'id'     => $permiso->modulo->id_modulo,
                            'nombre' => $permiso->modulo->nombre,
                        ]
                        : null,
                    'puede_ver'       => $permiso->puede_ver,
                    'puede_crear'     => $permiso->puede_crear,
                    'puede_editar'    => $permiso->puede_editar,
                    'puede_eliminar'  => $permiso->puede_eliminar,
                ]);
            }),
        ];
    }
}
