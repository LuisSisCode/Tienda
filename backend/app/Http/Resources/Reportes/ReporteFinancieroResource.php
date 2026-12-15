<?php

namespace App\Http\Resources\Reportes;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * ReporteFinancieroResource
 *
 * Contrato JSON para el reporte de Financiero / P&L v2.
 */
class ReporteFinancieroResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'moneda'            => config('app.currency_symbol', 'Bs'),
            'iso_moneda'        => config('app.currency', 'BOB'),
            'periodo'           => $this->resource['periodo'],
            'kpis'              => $this->resource['kpis'],
            'capital_snapshot'  => $this->resource['capital_snapshot'],
            'donuts'            => $this->resource['donuts'],
            'resumen_lateral'   => $this->resource['resumen_lateral'],
            'evolucion_mensual' => $this->resource['evolucion_mensual'],
            'tabla'             => $this->resource['tabla'],
        ];
    }
}
