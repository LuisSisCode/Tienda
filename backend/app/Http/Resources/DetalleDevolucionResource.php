<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DetalleDevolucionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id_detalle_devolucion,
            'id_devolucion'   => $this->id_devolucion,
            'id_detalle_v'    => $this->id_detalle_v,
            'cantidad'        => (int) $this->cantidad,
            'monto_devuelto'  => (float) $this->monto_devuelto,
            'detalle_venta'   => $this->whenLoaded('detalleVenta', fn () => [
                'id'              => $this->detalleVenta->id_detalle_v,
                'precio_unitario' => (float) $this->detalleVenta->precio_unitario,
                'cantidad'        => (int) $this->detalleVenta->cantidad,
                'variante'        => $this->detalleVenta->relationLoaded('variante') && $this->detalleVenta->variante 
                    ? [
                        'id'           => $this->detalleVenta->variante->id_variante,
                        'talla'        => $this->detalleVenta->variante->tallaRelacion?->valor ?? $this->detalleVenta->variante->talla,
                        'color'        => $this->detalleVenta->variante->colorRelacion?->nombre ?? $this->detalleVenta->variante->color,
                        'codigo_barra' => $this->detalleVenta->variante->codigo_barra,
                        'producto'     => $this->detalleVenta->variante->relationLoaded('producto') && $this->detalleVenta->variante->producto
                            ? [
                                'id'     => $this->detalleVenta->variante->producto->id_producto,
                                'nombre' => $this->detalleVenta->variante->producto->nombre_p,
                            ]
                            : null,
                    ]
                    : null,
                'pieza'           => $this->detalleVenta->relationLoaded('pieza') && $this->detalleVenta->pieza 
                    ? [
                        'id'           => $this->detalleVenta->pieza->id_pieza,
                        'codigo_barra' => $this->detalleVenta->pieza->codigo_barra,
                        'talla'        => $this->detalleVenta->pieza->tallaRelacion?->valor ?? $this->detalleVenta->pieza->talla,
                        'color'        => $this->detalleVenta->pieza->colorRelacion?->nombre ?? $this->detalleVenta->pieza->color,
                        'producto'     => $this->detalleVenta->pieza->relationLoaded('producto') && $this->detalleVenta->pieza->producto
                            ? [
                                'id'     => $this->detalleVenta->pieza->producto->id_producto,
                                'nombre' => $this->detalleVenta->pieza->producto->nombre_p,
                            ]
                            : null,
                    ]
                    : null,
            ]),
        ];
    }
}
