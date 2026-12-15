<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoriaInventarioResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id_categoria,
            'id_categoria'  => $this->id_categoria,
            'id_inventario' => $this->id_inventario,
            'nombre'        => $this->nombre,
            'descripcion'   => $this->descripcion,
            'activo'        => (bool) $this->activo,
            'inventario'    => $this->whenLoaded('inventario', fn () => [
                'id'            => $this->inventario->id_inventario,
                'id_inventario' => $this->inventario->id_inventario,
                'nombre'        => $this->inventario->nombre,
            ]),
            'creado_por'      => $this->whenLoaded('creador', fn () => [
                'id'     => $this->creador?->id_usuario,
                'nombre' => $this->creador?->nombre_completo,
            ]),
            'actualizado_por' => $this->whenLoaded('actualizador', fn () => [
                'id'     => $this->actualizador?->id_usuario,
                'nombre' => $this->actualizador?->nombre_completo,
            ]),
            'creado_en'      => $this->creado_en?->toIso8601String(),
            'actualizado_en' => $this->actualizado_en?->toIso8601String(),
        ];
    }
}
