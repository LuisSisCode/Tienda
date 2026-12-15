<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DevolucionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id_devolucion,
            'id_venta'         => $this->id_venta,
            'id_usuario'       => $this->id_usuario,
            'id_caja'          => $this->id_caja,
            'monto_reembolso'  => (float) $this->monto_reembolso,
            'motivo'           => $this->motivo,
            'fecha_devolucion' => $this->fecha_devolucion?->toIso8601String(),
            'creado_en'        => $this->creado_en?->toIso8601String(),
            'venta'            => $this->whenLoaded('venta', fn () => new VentaResource($this->venta)),
            'usuario'          => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
            'caja'             => $this->whenLoaded('caja', fn () => $this->caja ? [
                'id'     => $this->caja->id_caja,
                'estado' => $this->caja->estado?->value,
            ] : null),
            'detalles'         => $this->whenLoaded('detalles', fn () => 
                DetalleDevolucionResource::collection($this->detalles)
            ),
        ];
    }
}
