<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompraResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'                   => $this->id_compra,
            'fecha_compra'         => $this->fecha_compra?->toIso8601String(),
            'monto_total'          => (float) $this->monto_total,
            'metodo_pago'          => $this->metodo_pago,
            'fuente_fondos'        => $this->fuente_fondos ?? 'caja',
            'notas'                => $this->notas,
            'estado'               => $this->estado ?? 'completada',
            'fecha_anulacion'      => $this->fecha_anulacion?->toIso8601String(),
            'id_usuario_anulacion' => $this->id_usuario_anulacion,
            'motivo_anulacion'     => $this->motivo_anulacion,
            'creado_en'            => $this->creado_en?->toIso8601String(),
            'usuario'              => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
            'detalles'             => $this->whenLoaded('detalles', fn () =>
                $this->detalles->map(fn ($detalle) => [
                    'id'                     => $detalle->id_detalle_compra,
                    'cantidad'               => (int) $detalle->cantidad,
                    'precio_compra_unitario' => (float) $detalle->precio_compra_unitario,
                    'subtotal'               => (float) $detalle->subtotal,
                    'anulado'                => (bool) ($detalle->anulado ?? false),
                    'producto'               => $detalle->relationLoaded('producto') && $detalle->producto
                        ? [
                            'id'          => $detalle->producto->id_producto,
                            'nombre'      => $detalle->producto->nombre_p,
                            'tipo_manejo' => $detalle->producto->tipo_manejo,
                        ]
                        : null,
                    'variante'               => $detalle->relationLoaded('variante') && $detalle->variante
                        ? [
                            'id'           => $detalle->variante->id_variante,
                            'talla'        => $detalle->variante->talla,
                            'color'        => $detalle->variante->color,
                            'codigo_barra' => $detalle->variante->codigo_barra,
                        ]
                        : null,
                    'pieza'                  => $detalle->relationLoaded('piezaUnica') && $detalle->piezaUnica
                        ? [
                            'id'           => $detalle->piezaUnica->id_pieza,
                            'codigo_barra' => $detalle->piezaUnica->codigo_barra,
                            'estado'       => $detalle->piezaUnica->estado,
                        ]
                        : null,
                ])
            ),
        ];
    }
}
