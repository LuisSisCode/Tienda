<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ResumenFinancieroResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        return [
            'mes'                   => $this->mes?->format('Y-m'),
            'ingresos_totales'      => (float) $this->ingresos_totales,
            'gastos_corrientes'     => (float) $this->gastos_corrientes,
            'gastos_no_corrientes'  => (float) $this->gastos_no_corrientes,
            'retiros_personales'    => (float) $this->retiros_personales,
            'utilidad_operativa'    => (float) $this->utilidad_operativa,
            'utilidad_neta_negocio' => (float) $this->utilidad_neta_negocio,
        ];
    }
}
