<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VarianteResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id_variante,
            'id_producto'  => $this->id_producto,
            'id_talla'     => $this->id_talla,
            'id_color'     => $this->id_color,
            'talla'        => $this->tallaRelacion?->valor ?? $this->talla,
            'color'        => $this->colorRelacion?->nombre ?? $this->color,
            'codigo_hex'   => $this->colorRelacion?->codigo_hex,
            'codigo_barra' => $this->codigo_barra,
            'stock_actual' => (int) $this->stock_actual,
            'precio_venta' => $this->precio_venta !== null ? (float) $this->precio_venta : null,
            'activo'       => (bool) $this->activo,
            'creado_en'    => $this->creado_en?->toIso8601String(),
            // Producto cargado condicionalmente
            'producto'     => $this->whenLoaded('producto', fn () => [
                'id'     => $this->producto->id_producto,
                'nombre' => $this->producto->nombre_p,
                'tipo_manejo' => $this->producto->tipo_manejo?->value,
            ]),
            // Fotos de la variante cargadas condicionalmente
            'fotos'        => $this->whenLoaded('fotos', fn () =>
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
