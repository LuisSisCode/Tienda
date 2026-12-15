<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VentaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        $totalDevuelto = $this->relationLoaded('detalles')
            ? round((float) $this->detalles->sum(fn ($d) => $d->relationLoaded('devoluciones') ? (float) $d->devoluciones->sum('monto_devuelto') : 0.0), 2)
            : 0.0;

        $totalNeto = max(0.0, round((float) $this->total - $totalDevuelto, 2));

        return [
            'id'             => $this->id_venta,
            'numero_boleta'  => $this->numero_boleta,
            'cliente_nombre' => $this->cliente_nombre,
            'cliente'        => $this->cliente_nombre,
            'fecha_hora'     => $this->fecha_hora?->toIso8601String(),
            'subtotal'       => (float) $this->subtotal,
            'descuento'      => (float) $this->descuento,
            'total'          => (float) $this->total,
            'total_devuelto' => $totalDevuelto,
            'total_neto'     => $totalNeto,
            'monto_recibido' => $this->monto_recibido !== null ? (float) $this->monto_recibido : null,
            'cambio'         => $this->cambio !== null ? (float) $this->cambio : null,
            'estado'         => $this->estado?->value,
            'creado_en'      => $this->creado_en?->toIso8601String(),
            'usuario'        => $this->whenLoaded('usuario', fn () => [
                'id'     => $this->usuario->id_usuario,
                'nombre' => $this->usuario->nombre_completo,
            ]),
            'metodo_pago'    => $this->whenLoaded('metodoPago', fn () => [
                'id'     => $this->metodoPago->id_metodo_p,
                'nombre' => ($this->relationLoaded('pagos') && $this->pagos->count() > 1)
                    ? 'Mixto (' . $this->pagos->map(fn ($p) => $p->metodoPago?->nombre)->filter()->implode(' + ') . ')'
                    : $this->metodoPago->nombre,
            ]),
            'pagos'          => $this->whenLoaded('pagos', fn () =>
                $this->pagos->map(fn ($p) => [
                    'id_metodo_pago' => (int) $p->id_metodo_pago,
                    'metodo'         => $p->metodoPago?->nombre ?? 'Método',
                    'monto'          => (float) $p->monto,
                ])->values()
            ),
            'caja'           => $this->whenLoaded('caja', fn () => [
                'id'     => $this->caja->id_caja,
                'estado' => $this->caja->estado?->value,
            ]),
            'detalles'       => $this->whenLoaded('detalles', fn () => 
                $this->detalles->map(fn ($detalle) => [
                    'id'              => $detalle->id_detalle_v,
                    'cantidad'        => (int) $detalle->cantidad,
                    'cantidad_devuelta'=> $detalle->relationLoaded('devoluciones')
                        ? (int) $detalle->devoluciones->sum('cantidad')
                        : 0,
                    'monto_devuelto'   => $detalle->relationLoaded('devoluciones')
                        ? round((float) $detalle->devoluciones->sum('monto_devuelto'), 2)
                        : 0.0,
                    'precio_unitario' => (float) $detalle->precio_unitario,
                    'subtotal'        => (float) $detalle->subtotal,
                    'anulado'         => (bool) $detalle->anulado,
                    'fecha_anulacion' => $detalle->fecha_anulacion?->toIso8601String(),
                    'motivo_anulacion'=> $detalle->motivo_anulacion,
                    'variante'        => $detalle->relationLoaded('variante') && $detalle->variante 
                        ? [
                            'id'           => $detalle->variante->id_variante,
                            'talla'        => $detalle->variante->tallaRelacion?->valor ?? 'Única',
                            'color'        => $detalle->variante->colorRelacion?->nombre ?? 'Varios',
                            'codigo_barra' => $detalle->variante->codigo_barra,
                            'producto'     => $detalle->variante->relationLoaded('producto') && $detalle->variante->producto
                                ? [
                                    'id'     => $detalle->variante->producto->id_producto,
                                    'nombre' => $detalle->variante->producto->nombre_p,
                                ]
                                : null,
                        ]
                        : null,
                    'pieza'           => $detalle->relationLoaded('pieza') && $detalle->pieza 
                        ? [
                            'id'           => $detalle->pieza->id_pieza,
                            'codigo_barra' => $detalle->pieza->codigo_barra,
                            'talla'        => $detalle->pieza->tallaRelacion?->valor ?? 'Única',
                            'color'        => $detalle->pieza->colorRelacion?->nombre ?? 'Varios',
                            'producto'     => $detalle->pieza->relationLoaded('producto') && $detalle->pieza->producto
                                ? [
                                    'id'     => $detalle->pieza->producto->id_producto,
                                    'nombre' => $detalle->pieza->producto->nombre_p,
                                ]
                                : null,
                        ]
                        : null,
                ])
            ),
        ];
    }
}
