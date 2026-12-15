<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ConfiguracionResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id_configuracion,
            'clave'       => $this->clave,
            'valor'       => $this->valor,
            'descripcion' => $this->descripcion,
            'usuario'     => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
        ];
    }
}
