<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClienteResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     * Controla exactamente qué campos se exponen al cliente.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'        => $this->id_cliente,
            'nombre'    => $this->nombre,
            'telefono'  => $this->telefono,
            'cedula_i'  => $this->cedula_i,
            'direccion' => $this->direccion,
            'creado_en' => $this->creado_en?->toIso8601String(),
        ];
    }
}
