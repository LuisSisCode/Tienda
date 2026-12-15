<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LibroCajaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'                 => $this->id_financiero,
            'fecha'              => $this->fecha?->toIso8601String(),
            'categoria'          => $this->categoria, // nombre de la categoría en la vista
            'tipo'               => $this->tipo?->value,
            'clasificacion'      => $this->clasificacion?->value,
            'monto'              => (float) $this->monto,
            'descripcion'        => $this->descripcion,
            'numero_comprobante' => $this->numero_comprobante,
            'usuario'            => $this->usuario, // nombre del usuario en la vista
        ];
    }
}
