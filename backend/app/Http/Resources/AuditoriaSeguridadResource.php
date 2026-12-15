<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditoriaSeguridadResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'id'                  => $this->id_auditoria,
            'fecha'               => $this->fecha_hora?->toIso8601String(),
            'evento'              => $this->evento,
            'direccion_ip'        => $this->direccion_ip,
            'user_agent'          => $this->user_agent,
            'sistema_operativo'   => $this->sistema_operativo,
            'navegador'           => $this->navegador,
            'dispositivo'         => $this->dispositivo,
            'actor'               => $this->relationLoaded('actor') && $this->actor ? [
                'id'     => $this->actor->id_usuario,
                'nombre' => $this->actor->nombre_completo,
                'email'  => $this->actor->correo,
            ] : null,
            'afectado'            => $this->relationLoaded('afectado') && $this->afectado ? [
                'id'     => $this->afectado->id_usuario,
                'nombre' => $this->afectado->nombre_completo,
                'email'  => $this->afectado->correo,
            ] : null,
            'metadatos'           => $this->metadatos_adicionales,
        ];
    }
}
