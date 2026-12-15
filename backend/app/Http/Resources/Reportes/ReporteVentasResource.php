<?php

namespace App\Http\Resources\Reportes;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;


class ReporteVentasResource extends JsonResource
{
    /**
     * @param  \Illuminate\Http\Request  $request
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // $this->resource es el array devuelto por ReporteVentasService::obtener()
        $d = $this->resource;

        return [
            'success' => true,
            'data'    => [
                'moneda'             => config('app.currency_symbol', 'Bs'),
                'moneda_iso'         => config('app.currency', 'BOB'),
                'periodo'            => $d['periodo'],
                'granularidad'       => $d['granularidad'],
                'kpis'               => $this->formatKpis($d['kpis']),
                'donuts'             => $this->formatDonuts($d['donuts']),
                'curva_temporal'     => $d['curva_temporal'],
                'ranking_vendedores' => $d['ranking_vendedores'],
                'total_vendedores'   => $d['total_vendedores'],
                'tabla'              => $d['tabla'],
            ],
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Formateo de KPIs
    // ──────────────────────────────────────────────────────────────────────────

    private function formatKpis(array $kpis): array
    {
        return [
            'total_ventas' => [
                'valor'         => $kpis['total_ventas']['valor'],
                'count'         => $kpis['total_ventas']['count'],
                // null → el frontend oculta el badge de variación
                'variacion_pct' => $kpis['total_ventas']['variacion_pct'],
            ],
            'ticket_promedio' => [
                'valor'         => $kpis['ticket_promedio']['valor'],
                'variacion_pct' => $kpis['ticket_promedio']['variacion_pct'],
            ],
            'anulaciones' => [
                'count'   => $kpis['anulaciones']['count'],
                'monto'   => $kpis['anulaciones']['monto'],
                'percent' => $kpis['anulaciones']['percent'],
            ],
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Formateo de Donuts
    // ──────────────────────────────────────────────────────────────────────────

    private function formatDonuts(array $donuts): array
    {
        return [
            'estado_ventas'        => $donuts['estado_ventas'],
            'ventas_por_categoria' => $donuts['ventas_por_categoria'],
        ];
    }
}