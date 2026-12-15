<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditoriaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id_auditoria,
            'fecha'          => $this->fecha?->toIso8601String(),
            'tabla_afectada' => $this->tabla_afectada,
            'id_registro'    => $this->id_registro !== null ? (int) $this->id_registro : null,
            'accion'         => $this->accion,
            'datos_antes'    => $this->datos_antes,
            'datos_despues'  => $this->datos_despues,
            'usuario'        => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
        ];
    }
}
