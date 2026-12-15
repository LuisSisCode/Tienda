<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Carbon\Carbon;

class CatalogoResource extends JsonResource
{
    public const DIAS_PRODUCTO_NUEVO = 30;

    public function toArray(Request $request): array
    {
        $tipoManejo = is_object($this->tipo_manejo) ? $this->tipo_manejo->value : $this->tipo_manejo;
        $creadoEn = $this->creado_en
            ? ($this->creado_en instanceof Carbon ? $this->creado_en : Carbon::parse($this->creado_en))
            : null;

        return [
            'id_producto' => (int) $this->id_producto,
            'codigo_barras' => $this->codigo_barras ?? $this->codigo_barra ?? null,
            'nombre_p' => $this->nombre_p,
            'descripcion' => $this->descripcion,
            'tipo_manejo' => $tipoManejo,
            'categoria' => $this->categoria,
            'inventario' => $this->inventario,
            'precio_venta_base' => $this->precio_venta_base !== null ? number_format((float) $this->precio_venta_base, 2, '.', '') : null,
            'permite_alquiler' => (bool) $this->permite_alquiler,
            'precio_alquiler_base' => $this->precio_alquiler_base !== null ? number_format((float) $this->precio_alquiler_base, 2, '.', '') : null,
            'foto_principal' => $this->foto_principal,
            'creado_en' => $creadoEn ? $creadoEn->toJSON() : null,
            'disponible' => (bool) $this->disponible,
            'es_nuevo' => $creadoEn ? $creadoEn->gt(now()->subDays(self::DIAS_PRODUCTO_NUEVO)) : false,
        ];
    }
}
