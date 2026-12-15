<?php

namespace App\Http\Resources;

use App\Helpers\ImageValidationHelper;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

class AlquilerResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        $ahora = Carbon::now();
        $est = $this->estado instanceof \BackedEnum ? $this->estado->value : $this->estado;
        $fEst = $this->fecha_devolucion_estimada;

        if ($est === 'cancelado') {
            $estadoCalculado = 'cancelado';
        } elseif ($est === 'devuelto' || $this->fecha_devolucion_real !== null) {
            $estadoCalculado = 'devuelto';
        } elseif ($fEst && Carbon::parse($fEst)->lessThan($ahora)) {
            $estadoCalculado = 'atrasado';
        } else {
            $estadoCalculado = 'activo';
        }

        $multas = round((float) ($this->multa_retraso + $this->multa_danio), 2);

        $detallesCollection = $this->relationLoaded('detalles') && $this->detalles ? $this->detalles : collect();

        $items = $detallesCollection->map(function ($d) {
            $nombre = $d->pieza?->producto?->nombre_p 
                ?? $d->pieza?->producto?->nombre 
                ?? 'Prenda';

            return [
                'id_pieza'             => $d->id_pieza,
                'nombre'               => $nombre,
                'precio_alquiler'      => (float) $d->precio_alquiler,
                'condicion_entrega'    => $d->condicion_entrega ?? 'Buena',
                'condicion_devolucion' => $d->condicion_devolucion ?? 'Devuelta',
            ];
        })->all();

        $detallesMapped = $detallesCollection->map(function ($detalle) {
            $rawUrl = $detalle->pieza?->fotos?->firstWhere('es_principal', true)?->url 
                      ?? $detalle->pieza?->fotos?->first()?->url 
                      ?? $detalle->pieza?->producto?->fotos?->firstWhere('es_principal', true)?->url 
                      ?? $detalle->pieza?->producto?->fotos?->first()?->url 
                      ?? null;

            return [
                'id'                   => $detalle->id_detalle_a,
                'id_pieza'             => $detalle->id_pieza,
                'precio_alquiler'      => (float) $detalle->precio_alquiler,
                'condicion_entrega'    => $detalle->condicion_entrega,
                'condicion_devolucion' => $detalle->condicion_devolucion,
                'pieza' => $detalle->relationLoaded('pieza') && $detalle->pieza
                    ? [
                        'id'           => $detalle->pieza->id_pieza,
                        'codigo_barra' => $detalle->pieza->codigo_barra,
                        'talla'        => $detalle->pieza->tallaRelacion?->valor ?? $detalle->pieza->talla ?? 'Única',
                        'color'        => $detalle->pieza->colorRelacion?->nombre ?? $detalle->pieza->color ?? 'Varios',
                        'imagen_url'   => ImageValidationHelper::formatPhotoUrl($rawUrl),
                        'producto'     => $detalle->pieza->relationLoaded('producto') && $detalle->pieza->producto
                            ? [
                                'id'     => $detalle->pieza->producto->id_producto,
                                'nombre' => $detalle->pieza->producto->nombre_p,
                            ]
                            : null,
                    ]
                    : null,
            ];
        })->all();

        return [
            'id_alquiler'               => $this->id_alquiler,
            'id'                        => $this->id_alquiler, // Mantener id entero original
            'codigo'                    => "#ALQ-{$this->id_alquiler}",
            'cliente'                   => [
                'id'       => $this->cliente?->id_cliente,
                'nombre'   => $this->cliente?->nombre ?? 'Cliente',
                'telefono' => $this->cliente?->telefono ?? '',
                'cedula_i' => $this->cliente?->cedula_i ?? '',
                'direccion'=> $this->cliente?->direccion ?? '',
            ],
            'cliente_nombre'            => $this->cliente?->nombre ?? 'Cliente',
            'telefono'                  => $this->cliente?->telefono ?? '',
            'vendedor'                  => $this->usuario?->nombre_completo ?? $this->usuario?->nombre ?? 'Admin',
            'usuario'                   => [
                'id'     => $this->usuario?->id_usuario,
                'nombre' => $this->usuario?->nombre_completo ?? $this->usuario?->nombre ?? 'Admin',
            ],
            'metodo_pago'               => ($this->relationLoaded('pagos') && $this->pagos->count() > 1)
                ? 'Mixto (' . $this->pagos->map(fn ($p) => $p->metodoPago?->nombre)->filter()->implode(' + ') . ')'
                : ($this->metodoPago?->nombre ?? 'Efectivo'),
            'pagos'                     => $this->whenLoaded('pagos', fn () =>
                $this->pagos->map(fn ($p) => [
                    'id_metodo_p' => (int) $p->id_metodo_p,
                    'metodo'      => $p->metodoPago?->nombre ?? 'Método',
                    'monto'       => (float) $p->monto,
                ])->values()
            ),
            'fecha_alquiler'            => $this->fecha_alquiler?->toIso8601String(),
            'fecha_devolucion_estimada' => $this->fecha_devolucion_estimada?->toIso8601String(),
            'fecha_devolucion_real'     => $this->fecha_devolucion_real?->toIso8601String(),
            'estado'                    => $estadoCalculado,
            'multas'                    => $multas,
            'multa_retraso'             => (float) $this->multa_retraso,
            'multa_danio'               => (float) $this->multa_danio,
            'total_alquiler'            => (float) $this->total_alquiler,
            'total'                     => (float) $this->total_alquiler,
            'monto_recibido'            => $this->monto_recibido !== null ? (float) $this->monto_recibido : null,
            'cambio'                    => $this->cambio !== null ? (float) $this->cambio : null,
            'garantia' => [
                'tipo'     => $this->garantia?->tipo instanceof \BackedEnum ? $this->garantia->tipo->value : ($this->garantia?->tipo ?? 'efectivo'),
                'monto'    => (float) ($this->garantia?->monto ?? 0),
                'devuelto' => (bool) ($this->garantia?->devuelto ?? false),
                'detalle'  => $this->garantia?->detalle ?? '',
            ],
            'items'                     => $items,
            'detalles'                  => $detallesMapped,
        ];
    }
}
