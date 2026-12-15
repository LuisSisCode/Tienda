<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MovimientoFinancieroResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'                 => $this->id_financiero,
            'monto'              => (float) $this->monto,
            'descripcion'        => $this->descripcion,
            'numero_comprobante' => $this->numero_comprobante,
            'fecha'              => $this->fecha?->toIso8601String(),
            'creado_en'          => $this->creado_en?->toIso8601String(),
            'categoria' => $this->whenLoaded('categoria', fn () => [
                'id'            => $this->categoria->id_movimiento,
                'nombre'        => $this->categoria->nombre,
                'tipo'          => $this->categoria->tipo?->value,
                'clasificacion' => $this->categoria->clasificacion?->value,
            ]),
            'usuario' => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
            'id_venta'    => $this->id_venta,
            'id_alquiler' => $this->id_alquiler,
        ];
    }
}
