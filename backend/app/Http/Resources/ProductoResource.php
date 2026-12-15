<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id_producto' => $this->id_producto,
            'nombre' => $this->nombre_p,
            'descripcion' => $this->descripcion,
            'tipo_manejo' => $this->tipo_manejo,
            'permite_alquiler' => $this->permite_alquiler,
            'precio_venta_base' => $this->precio_venta_base,
            'precio_alquiler_base' => $this->precio_alquiler_base,
            'activo' => $this->activo,
            'categoria' => $this->whenLoaded('categoria', function () {
                return $this->categoria->nombre;
            }),
            'fotos' => FotoResource::collection($this->whenLoaded('fotos')),
        ];
    }
}
