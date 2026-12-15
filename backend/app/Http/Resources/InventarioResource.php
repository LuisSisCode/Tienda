<?php

namespace App\Http\Resources;

use App\Helpers\ImageValidationHelper;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventarioResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id_inventario,
            'id_inventario' => $this->id_inventario,
            'nombre'        => $this->nombre,
            'descripcion' => $this->descripcion,
            'foto'        => ImageValidationHelper::formatPhotoUrl($this->foto),
            'activo'      => (bool) $this->activo,
            'creado_en'   => $this->creado_en?->toIso8601String(),
            // Categorías cargadas solo cuando se solicitan explícitamente
            'categorias'  => $this->whenLoaded('categorias', function () {
                return $this->categorias->map(fn ($cat) => [
                    'id'          => $cat->id_categoria,
                    'nombre'      => $cat->nombre,
                    'descripcion' => $cat->descripcion,
                    'activo'      => (bool) $cat->activo,
                ]);
            }),
        ];
    }
}
