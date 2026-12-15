<?php

namespace App\Http\Resources\Reportes;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * ReporteResumenResource
 *
 * Contrato JSON para el reporte de Resumen / Dashboard Ejecutivo v2.
 */
class ReporteResumenResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'success' => true,
            'data'    => [
                'moneda'               => $this->resource['moneda'],
                'periodo'              => $this->resource['periodo'],
                'kpis'                 => $this->resource['kpis'],
                'evolucion_comercial'  => $this->resource['evolucion_comercial'],
                'top_productos'        => $this->resource['top_productos'],
                'desempeno_vendedores' => $this->resource['desempeno_vendedores'],
            ],
        ];
    }
}
