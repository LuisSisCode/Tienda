<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CajaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id_caja,
            'monto_apertura' => (float) $this->monto_apertura,
            'monto_cierre'   => $this->monto_cierre !== null ? (float) $this->monto_cierre : null,
            'fecha_apertura' => $this->fecha_apertura?->toIso8601String(),
            'fecha_cierre'   => $this->fecha_cierre?->toIso8601String(),
            'estado'         => $this->estado instanceof \App\Enums\EstadoCaja ? $this->estado->value : (string) $this->estado,
            'observaciones'  => $this->observaciones,
            'es_prueba'      => (bool) $this->es_prueba,
            'usuario_apertura' => $this->whenLoaded('usuarioApertura', fn () => $this->usuarioApertura ? [
                'id'     => $this->usuarioApertura->id_usuario,
                'nombre' => $this->usuarioApertura->nombre_completo,
            ] : null),
            'usuario_cierre' => $this->whenLoaded('usuarioCierre', fn () => $this->usuarioCierre ? [
                'id'     => $this->usuarioCierre->id_usuario,
                'nombre' => $this->usuarioCierre->nombre_completo,
            ] : null),
        ];
    }
}
