<?php

namespace App\Http\Resources\Reportes;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * ReporteProductosResource
 *
 * Da forma al JSON de salida del endpoint GET /admin/reportes/v2/productos.
 * El frontend (ProductosTab.jsx) consume esta estructura estandarizada.
 */
class ReporteProductosResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @param  Request  $request
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $d = $this->resource;

        return [
            'success' => true,
            'data'    => [
                'moneda'            => config('app.currency_symbol', 'Bs'),
                'moneda_iso'        => config('app.currency', 'BOB'),
                'periodo'           => $d['periodo'],
                'inventarios_lista' => $d['inventarios_lista'] ?? [],
                'id_inventario'      => $d['id_inventario'] ?? null,
                'categorias_lista'  => $d['categorias_lista'] ?? [],
                'id_categoria'      => $d['id_categoria'] ?? null,
                'kpis'             => $d['kpis'],
                'donuts'         => $d['donuts'],
                'top_productos' => $d['top_productos'],
                'alertas_stock' => $d['alertas_stock'],
                'tabla'          => $d['tabla'],
            ],
        ];
    }
}
