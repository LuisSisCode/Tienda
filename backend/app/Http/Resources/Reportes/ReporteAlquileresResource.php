<?php

namespace App\Http\Resources\Reportes;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * ReporteAlquileresResource
 *
 * Contrato JSON para el reporte ② de Alquileres.
 */
class ReporteAlquileresResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $d = $this->resource;

        return [
            'success' => true,
            'data'    => [
                'moneda'                 => config('app.currency_symbol', 'Bs'),
                'moneda_iso'             => config('app.currency', 'BOB'),
                'periodo'                => $d['periodo'],
                'granularidad'           => $d['granularidad'],
                'kpis'                   => $d['kpis'],
                'donuts'                 => $d['donuts'],
                'curva_temporal'         => $d['curva_temporal'],
                'bloque_atrasados'       => $d['bloque_atrasados'],
                'proximas_devoluciones'  => $d['proximas_devoluciones'],
                'total_proximas_7_dias'  => $d['total_proximas_7_dias'] ?? 0,
                'tabla'                  => $d['tabla'],
            ],
        ];
    }
}