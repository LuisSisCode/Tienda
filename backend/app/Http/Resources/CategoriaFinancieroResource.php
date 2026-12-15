<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoriaFinancieroResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'                => $this->id_movimiento,
            'nombre'            => $this->nombre,
            'descripcion'       => $this->descripcion ?? null,
            'tipo'              => $this->tipo?->value,
            'clasificacion'     => $this->clasificacion?->value,
            'es_sistema'        => (bool) $this->es_sistema,
            'movimientos_count' => (int) $this->movimientos_financieros_count,
        ];
    }
}
