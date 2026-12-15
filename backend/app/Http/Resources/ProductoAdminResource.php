<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

class ProductoAdminResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     * Vista de administración: incluye precios, auditoría y relaciones.
     */
    public function toArray(Request $request): array
    {
        $stockTotal = 0;
        if ($this->tipo_manejo === \App\Enums\TipoManejoProducto::PIEZA_UNICA) {
            if ($this->relationLoaded('piezasUnicas')) {
                $stockTotal = (int) $this->piezasUnicas->where('estado', \App\Enums\EstadoPieza::DISPONIBLE)->count();
            }
        } elseif ($this->relationLoaded('variantes')) {
            $stockTotal = (int) $this->variantes->where('activo', true)->sum('stock_actual');
        }

        $fotoPrincipal = null;
        if ($this->relationLoaded('fotos') && $this->fotos->isNotEmpty()) {
            $principal = $this->fotos->firstWhere('es_principal', true) ?? $this->fotos->first();
            $fotoPrincipal = \App\Helpers\ImageValidationHelper::formatPhotoUrl($principal?->url);
        }

        // Permiso explícito para visualizar costos de compra y auditoría sensible (FIX #1)
        $puedeVerCostos = $request->user()?->can('verCostos', \App\Models\Producto::class) ?? false;

        return [
            'id'                   => $this->id_producto,
            'nombre'               => $this->nombre_p,
            'descripcion'          => $this->descripcion,
            'codigo_barras'        => $this->codigo_barras,
            'id_marca'             => $this->id_marca,
            'tipo_manejo'          => $this->tipo_manejo?->value,
            'permite_alquiler'     => (bool) $this->permite_alquiler,
            'precio_compra'        => $this->when($puedeVerCostos, $this->precio_compra !== null ? (float) $this->precio_compra : null),
            'precio_venta_base'    => (float) $this->precio_venta_base,
            'precio_alquiler_base' => $this->precio_alquiler_base !== null ? (float) $this->precio_alquiler_base : null,
            'stock_minimo'         => $this->tipo_manejo?->value === 'pieza_unica' ? null : (int) $this->stock_minimo,
            'stock_total'          => $stockTotal,
            'stock_bajo'           => $this->tipo_manejo?->value === 'pieza_unica' ? false : ($stockTotal <= (int) $this->stock_minimo),
            'foto_principal'       => $fotoPrincipal,
            'id_categoria'         => $this->id_categoria,
            'activo'               => (bool) $this->activo,
            'creado_en'            => $this->creado_en?->toIso8601String(),
            'actualizado_en'       => $this->actualizado_en?->toIso8601String(),
            // Relaciones cargadas condicionalmente
            'categoria'            => $this->whenLoaded('categoria', fn () => [
                'id'            => $this->categoria->id_categoria,
                'id_categoria'  => $this->categoria->id_categoria,
                'id_inventario' => $this->categoria->id_inventario,
                'nombre'        => $this->categoria->nombre,
            ]),
            'marca'                => $this->whenLoaded('marca', fn () => $this->marca ? [
                'id'     => $this->marca->id_marca,
                'nombre' => $this->marca->nombre,
            ] : null),
            'creado_por'           => $this->when($puedeVerCostos && $this->relationLoaded('creador'), fn () => [
                'id'     => $this->creador?->id_usuario,
                'nombre' => $this->creador?->nombre_completo,
            ]),
            'actualizado_por'      => $this->when($puedeVerCostos && $this->relationLoaded('actualizador'), fn () => [
                'id'     => $this->actualizador?->id_usuario,
                'nombre' => $this->actualizador?->nombre_completo,
            ]),
            'fotos'                => FotoResource::collection($this->whenLoaded('fotos')),
            'variantes'            => $this->whenLoaded('variantes', function () use ($puedeVerCostos) {
                return $this->variantes->where('activo', true)->values()->map(function ($v) use ($puedeVerCostos) {
                    $costoVar = $v->precio_compra ?? $this->precio_compra;
                    return [
                        'id'           => $v->id_variante,
                        'id_talla'     => $v->id_talla,
                        'talla'        => $v->tallaRelacion?->valor,
                        'id_color'     => $v->id_color,
                        'color'        => $v->colorRelacion ? [
                            'id'         => $v->colorRelacion->id_color,
                            'nombre'     => $v->colorRelacion->nombre,
                            'codigo_hex' => $v->colorRelacion->codigo_hex,
                        ] : null,
                        'color_nombre' => $v->colorRelacion?->nombre,
                        'color_hex'    => $v->colorRelacion?->codigo_hex,
                        'codigo'       => $v->codigo_barra,
                        'codigo_barra' => $v->codigo_barra,
                        'stock'        => (int) $v->stock_actual,
                        'stock_actual' => (int) $v->stock_actual,
                        'precio_compra'=> $this->when($puedeVerCostos, $costoVar !== null ? (float) $costoVar : null),
                        'precio_venta' => $v->precio_venta !== null ? (float) $v->precio_venta : (float) $this->precio_venta_base,
                        'activo'       => (bool) $v->activo,
                    ];
                });
            }),
            'piezas_unicas'        => $this->whenLoaded('piezasUnicas', function () use ($puedeVerCostos) {
                return $this->piezasUnicas->map(function ($p) use ($puedeVerCostos) {
                    $costoPieza = $p->precio_compra ?? $this->precio_compra;
                    return [
                        'id'              => $p->id_pieza,
                        'id_talla'        => $p->id_talla,
                        'talla'           => $p->tallaRelacion?->valor,
                        'id_color'        => $p->id_color,
                        'color'           => $p->colorRelacion ? [
                            'id'         => $p->colorRelacion->id_color,
                            'nombre'     => $p->colorRelacion->nombre,
                            'codigo_hex' => $p->colorRelacion->codigo_hex,
                        ] : null,
                        'color_nombre'    => $p->colorRelacion?->nombre,
                        'color_hex'       => $p->colorRelacion?->codigo_hex,
                        'codigo'          => $p->codigo_barra,
                        'codigo_barra'    => $p->codigo_barra,
                        'estado'          => $p->estado?->value,
                        'precio_compra'   => $this->when($puedeVerCostos, $costoPieza !== null ? (float) $costoPieza : null),
                        'precio_venta'    => $p->precio_venta !== null ? (float) $p->precio_venta : (float) $this->precio_venta_base,
                        'precio_alquiler' => $p->precio_alquiler !== null ? (float) $p->precio_alquiler : null,
                        'notas'           => $this->when($puedeVerCostos, $p->notas),
                        'fecha_ingreso'   => $this->when($puedeVerCostos, $p->fecha_ingreso?->toIso8601String()),
                        'activo'          => (bool) ($p->activo ?? true),
                    ];
                });
            }),
        ];
    }
}
