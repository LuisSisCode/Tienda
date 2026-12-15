<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PiezaUnicaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id_pieza,
            'id_producto'     => $this->id_producto,
            'id_talla'        => $this->id_talla,
            'id_color'        => $this->id_color,
            'codigo_barra'    => $this->codigo_barra,
            'talla'           => $this->tallaRelacion?->valor ?? $this->talla,
            'color'           => $this->colorRelacion?->nombre ?? $this->color,
            'codigo_hex'      => $this->colorRelacion?->codigo_hex,
            'estado'          => $this->estado?->value,
            'precio_venta'    => $this->precio_venta !== null ? (float) $this->precio_venta : null,
            'precio_alquiler' => $this->precio_alquiler !== null ? (float) $this->precio_alquiler : null,
            'fecha_ingreso'   => $this->fecha_ingreso?->toDateString(),
            'notas'           => $this->notas,
            'creado_en'       => $this->creado_en?->toIso8601String(),
            // Producto cargado condicionalmente
            'producto'        => $this->whenLoaded('producto', fn () => [
                'id'                   => $this->producto->id_producto,
                'nombre'               => $this->producto->nombre_p,
                'codigo_barras'        => $this->producto->codigo_barras,
                'precio_alquiler_base' => $this->producto->precio_alquiler_base !== null ? (float) $this->producto->precio_alquiler_base : null,
                'permite_alquiler'     => (bool) $this->producto->permite_alquiler,
                'tipo_manejo'          => $this->producto->tipo_manejo?->value,
            ]),
            // Fotos de la pieza cargadas condicionalmente
            'fotos'           => $this->whenLoaded('fotos', fn () =>
                $this->fotos->map(fn ($foto) => [
                    'id'           => $foto->id_foto,
                    'url'          => $foto->url,
                    'tipo_foto'    => $foto->tipo_foto?->value,
                    'es_principal' => (bool) $foto->es_principal,
                    'orden'        => $foto->orden,
                ])
            ),
        ];
    }
}
