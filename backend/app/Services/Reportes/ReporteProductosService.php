<?php

namespace App\Services\Reportes;

use App\Services\Concerns\FiltroFechaTrait;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ReporteProductosService
 *
 * Servicio de analítica y reporte ④ Productos (Catálogo General / Por Categoría de Inventario).
 * Consulta directamente la base de datos vía DB::table() evitando la sobrecarga
 * de Eloquent y los casteos automáticos de enums.
 */
class ReporteProductosService
{
    use FiltroFechaTrait;

    /**
     * Paleta de colores para gráficos de donuts.
     */
    private const DONUT_COLORS = [
        '#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
        '#06b6d4', '#ec4899', '#f97316', '#14b8a6', '#64748b',
    ];

    /**
     * Columnas de ordenamiento permitidas para la tabla paginada (whitelist).
     * Deben coincidir con los alias expuestos en el SELECT de obtenerTabla().
     */
    private const SORT_WHITELIST = [
        'id_producto', 'nombre', 'tipo_manejo', 'stock_actual', 'precio_venta',
        'unidades_vendidas', 'ingresos', 'utilidad', 'margen_pct', 'creado_en',
    ];

    /**
     * Genera la estructura completa de datos para el Reporte ④ Productos.
     *
     * @param  array  $filtros
     * @return array
     */
    public function obtener(array $filtros): array
    {
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        // id_inventario representa la categoría principal (Fajas, Vestidos, etc.)
        $idInventario = !empty($filtros['id_inventario'])
            ? (int) $filtros['id_inventario']
            : (!empty($filtros['id_categoria']) ? (int) $filtros['id_categoria'] : null);

        $formato = $filtros['formato'] ?? 'json';
        $isExport = $formato !== 'json';

        // Para la exportación (PDF/Excel), se desactiva la paginación y se ignoran los filtros locales de la tabla (búsqueda, tipo_manejo, estado_stock)
        $filtrosTabla = $filtros;
        if ($isExport) {
            $filtrosTabla['per_page'] = 10000;
            unset($filtrosTabla['buscar'], $filtrosTabla['tipo_manejo'], $filtrosTabla['estado_stock']);
        }

        $categoriasLista = $this->obtenerListaCategorias();
        $kpis            = $this->calcularKpis($inicio, $fin, $rangoAnterior, $rangoAnioAnterior, $idInventario);
        $donuts          = $this->obtenerDonuts($inicio, $fin, $idInventario);
        $topProductos    = $this->obtenerTopProductos($inicio, $fin, $idInventario);
        $alertasStock    = $this->obtenerAlertasStock($idInventario);
        $tabla           = $this->obtenerTabla($inicio, $fin, $filtrosTabla);

        // Resolución de categoría legible
        $categoriaLegible = 'Todas las categorías';
        if ($idInventario) {
            foreach ($categoriasLista as $cat) {
                if ($cat['id_inventario'] === $idInventario) {
                    $categoriaLegible = $cat['nombre'];
                    break;
                }
            }
        }

        // Resolución de período legible
        \Carbon\Carbon::setLocale('es');
        $p = $filtros['periodo'] ?? 'este_mes';
        $fInicioStr = $inicio ? $inicio->format('d/m/Y') : '';
        $fFinStr = $fin ? $fin->format('d/m/Y') : '';

        if ($p === 'personalizado') {
            $periodoLegible = "Rango personalizado — {$fInicioStr} al {$fFinStr}";
        } elseif ($p === 'hoy') {
            $periodoLegible = "Hoy — " . ($inicio ? $inicio->format('d/m/Y') : now()->format('d/m/Y'));
        } elseif ($p === 'todo') {
            $periodoLegible = "Histórico completo";
        } else {
            $labelsP = [
                'esta_semana' => 'Esta semana',
                'este_mes'    => 'Este mes',
                'este_anio'   => 'Este año',
            ];
            $lblP = $labelsP[$p] ?? ucfirst(str_replace('_', ' ', $p));
            $periodoLegible = "{$lblP} — {$fInicioStr} al {$fFinStr}";
        }

        $user = auth()->user();
        $usuarioExporta = $user ? trim(($user->nombre ?? '') . ' ' . ($user->apellidos ?? '')) : 'Admin Giana';
        if (empty($usuarioExporta)) {
            $usuarioExporta = $user->correo ?? 'Admin Giana';
        }

        return [
            'moneda'           => config('app.currency_symbol', 'Bs'),
            'periodo'          => [
                'clave'  => $filtros['periodo'] ?? 'este_mes',
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio ? $inicio->toDateString() : null,
                'fin'    => $fin ? $fin->toDateString() : null,
            ],
            'periodo_legible'   => $periodoLegible,
            'categoria_legible' => $categoriaLegible,
            'usuario_exporta'   => $usuarioExporta,
            'categorias_lista'  => $categoriasLista,
            'id_inventario'     => $idInventario,
            'kpis'              => $kpis,
            'donuts'            => $donuts,
            'top_productos'     => $topProductos,
            'alertas_stock'     => $alertasStock,
            'tabla'             => $tabla,
        ];
    }

    private function obtenerListaCategorias(): array
    {
        $invs = DB::table('inventarios as i')
            ->leftJoin('categoria_inventarios as c', 'c.id_inventario', '=', 'i.id_inventario')
            ->leftJoin('productos as p', function ($join) {
                $join->on('p.id_categoria', '=', 'c.id_categoria')
                     ->where('p.activo', '=', true);
            })
            ->where('i.activo', true)
            ->groupBy('i.id_inventario', 'i.nombre')
            ->select('i.id_inventario', 'i.nombre', DB::raw('COUNT(p.id_producto) as total_productos'))
            ->orderBy('i.id_inventario', 'asc')
            ->get();

        return $invs->map(fn($i) => [
            'id_inventario' => (int) $i->id_inventario,
            'nombre'        => $i->nombre,
            'count'         => (int) $i->total_productos,
        ])->toArray();
    }

    private function calcularVariacionPct(float|int $previo, float|int $actual): ?float
    {
        if ($previo <= 0) {
            return null;
        }
        return round((($actual - $previo) / $previo) * 100, 2);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 1. CÁLCULO DE KPIS Y VARIACIONES
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularKpis(?Carbon $inicio, ?Carbon $fin, ?array $rangoAnterior, ?array $rangoAnioAnterior = null, ?int $idInventario = null): array
    {
        // 1. Productos Activos (conteo actual)
        $qActivos = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true);

        if ($idInventario) {
            $qActivos->where('ci.id_inventario', $idInventario);
        }
        $productosActivos = $qActivos->count();

        // Stock actual por producto (hoy)
        $stocks = $this->calcularStocksProductosActivos($idInventario);

        $stockBajoCount    = 0;
        $stockAgotadoCount = 0;

        foreach ($stocks as $item) {
            if ($item['estado_stock'] === 'agotado') {
                $stockAgotadoCount++;
            } elseif ($item['estado_stock'] === 'bajo') {
                $stockBajoCount++;
            }
        }

        // Ventas en el período actual (incluye auditoría de costeo y margen ponderado)
        $ventasActual   = $this->obtenerMetricasVentasPeriodo($inicio, $fin, $idInventario);
        $ingresosActual = $ventasActual['ingresos'];
        $utilidadActual = $ventasActual['utilidad'];
        $margenActual   = $ingresosActual > 0 ? round(($utilidadActual / $ingresosActual) * 100, 2) : 0.0;

        $unidadesTotales   = $ventasActual['unidades_totales'];
        $unidadesSinCosto  = $ventasActual['unidades_sin_costo'];
        $pctConCosto       = $unidadesTotales > 0
            ? round((($unidadesTotales - $unidadesSinCosto) / $unidadesTotales) * 100, 1)
            : 100.0;

        // Período anterior (para variaciones %)
        $varProductosActivos = null;
        $varIngresos = null;
        $varUtilidad = null;
        $varMargen   = null;
        $varStockBajo = null;
        $varAgotados  = null;

        if ($rangoAnterior) {
            [$inicioPrev, $finPrev] = $rangoAnterior;

            $qPrev = DB::table('productos as p')
                ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
                ->where('p.creado_en', '<=', $finPrev)
                ->where(function ($sub) use ($finPrev) {
                    $sub->where('p.activo', true)
                        ->orWhere('p.actualizado_en', '>', $finPrev);
                });
            if ($idInventario) {
                $qPrev->where('ci.id_inventario', $idInventario);
            }
            $productosActivosPrev = $qPrev->count();
            $varProductosActivos  = $this->calcularVariacionPct($productosActivosPrev, $productosActivos);

            $ventasPrev   = $this->obtenerMetricasVentasPeriodo($inicioPrev, $finPrev, $idInventario);
            $ingresosPrev = $ventasPrev['ingresos'];
            $utilidadPrev = $ventasPrev['utilidad'];
            $margenPrev   = $ingresosPrev > 0 ? round(($utilidadPrev / $ingresosPrev) * 100, 2) : 0.0;

            $varIngresos = $this->calcularVariacionPct($ingresosPrev, $ingresosActual);
            $varUtilidad = $this->calcularVariacionPct($utilidadPrev, $utilidadActual);
            $varMargen   = $this->calcularVariacionPct($margenPrev, $margenActual);

            $stocksPrev   = $this->calcularStocksEnInstante($finPrev, $idInventario);
            $varStockBajo = $this->calcularVariacionPct($stocksPrev['stock_bajo'], $stockBajoCount);
            $varAgotados  = $this->calcularVariacionPct($stocksPrev['agotados'], $stockAgotadoCount);
        }

        // Año Anterior (YoY)
        $varAnualIngresos = null;
        $ingresosYoY = 0.0;

        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $ventasYoY   = $this->obtenerMetricasVentasPeriodo($inicioYoY, $finYoY, $idInventario);
            $ingresosYoY = $ventasYoY['ingresos'];
            $varAnualIngresos = $this->calcularVariacionPct($ingresosYoY, $ingresosActual);
        }

        return [
            'productos_activos' => [
                'valor'         => $productosActivos,
                'variacion_pct' => $varProductosActivos,
            ],
            'stock_bajo' => [
                'valor'         => $stockBajoCount,
                'variacion_pct' => $varStockBajo,
            ],
            'stock_agotado' => [
                'valor'         => $stockAgotadoCount,
                'variacion_pct' => $varAgotados,
            ],
            'productos_agotados' => [
                'valor'         => $stockAgotadoCount,
                'variacion_pct' => $varAgotados,
            ],
            'ingresos_totales' => [
                'valor'               => round($ingresosActual, 2),
                'valor_prev_year'     => round($ingresosYoY, 2),
                'variacion_pct'       => $varIngresos,
                'variacion_anual_pct' => $varAnualIngresos,
            ],
            'utilidad_neta' => [
                'valor'         => round($utilidadActual, 2),
                'variacion_pct' => $varUtilidad,
            ],
            'utilidad_total' => [
                'valor'         => round($utilidadActual, 2),
                'variacion_pct' => $varUtilidad,
            ],
            'margen_promedio' => [
                'valor'         => $margenActual,
                'variacion_pct' => $varMargen,
            ],
            'margen_ponderado' => [
                'valor'         => $margenActual,
                'variacion_pct' => $varMargen,
            ],
            'costeo_auditoria' => [
                'unidades_totales'   => $unidadesTotales,
                'unidades_sin_costo' => $unidadesSinCosto,
                'pct_con_costo'      => $pctConCosto,
            ],
            'salud_costeo' => [
                'unidades_totales'   => $unidadesTotales,
                'unidades_sin_costo' => $unidadesSinCosto,
                'pct_con_costo'      => $pctConCosto,
            ],
        ];
    }

    private function obtenerMetricasVentasPeriodo(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        $q = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($idInventario) {
            $q->where('ci.id_inventario', $idInventario);
        }

        if ($inicio && $fin) {
            $q->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $stats = $q->selectRaw('
                SUM(dv.subtotal) as ingresos,
                SUM(CASE WHEN dv.costo_unitario IS NOT NULL THEN (dv.precio_unitario - dv.costo_unitario) * dv.cantidad ELSE 0 END) as utilidad,
                SUM(CASE WHEN dv.costo_unitario IS NULL THEN dv.cantidad ELSE 0 END) as unidades_sin_costo,
                SUM(dv.cantidad) as unidades_totales
            ')->first();

        return [
            'ingresos'           => (float) ($stats->ingresos ?? 0),
            'utilidad'           => (float) ($stats->utilidad ?? 0),
            'unidades_sin_costo' => (int) ($stats->unidades_sin_costo ?? 0),
            'unidades_totales'   => (int) ($stats->unidades_totales ?? 0),
        ];
    }

    /**
     * Obtiene el stock actual y estado de stock para los productos activos (HOY).
     */
    private function calcularStocksProductosActivos(?int $idInventario = null): array
    {
        $query = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true);

        if ($idInventario) {
            $query->where('ci.id_inventario', $idInventario);
        }

        $productos = $query->get(['p.id_producto', 'p.tipo_manejo', 'p.stock_minimo']);

        $resultado = [];

        $stockVariantes = DB::table('variantes_producto')
            ->where('activo', true)
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('SUM(stock_actual) as total_stock'))
            ->pluck('total_stock', 'id_producto');

        $piezasDisponibles = DB::table('piezas_unicas')
            ->where('estado', 'disponible')
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('COUNT(*) as total_piezas'))
            ->pluck('total_piezas', 'id_producto');

        foreach ($productos as $p) {
            if ($p->tipo_manejo === 'stock') {
                $stockActual = (int) ($stockVariantes[$p->id_producto] ?? 0);
            } else {
                $stockActual = (int) ($piezasDisponibles[$p->id_producto] ?? 0);
            }

            $stockMinimo = (int) ($p->stock_minimo ?? 0);
            $estadoStock = 'normal';

            if ($stockActual == 0) {
                $estadoStock = 'agotado';
            } elseif ($stockMinimo > 0 && $stockActual <= $stockMinimo) {
                $estadoStock = 'bajo';
            }

            $resultado[$p->id_producto] = [
                'id_producto'  => $p->id_producto,
                'tipo_manejo'  => $p->tipo_manejo,
                'stock_actual' => $stockActual,
                'stock_minimo' => $stockMinimo,
                'estado_stock' => $estadoStock,
            ];
        }

        return $resultado;
    }

    private function calcularStocksEnInstante(Carbon $t, ?int $idInventario = null): array
    {
        $q = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true)
            ->where('p.creado_en', '<=', $t);

        if ($idInventario) {
            $q->where('ci.id_inventario', $idInventario);
        }

        $productos = $q->get(['p.id_producto', 'p.tipo_manejo', 'p.stock_minimo']);

        if ($productos->isEmpty()) {
            return ['stock_bajo' => 0, 'agotados' => 0];
        }

        $ids = $productos->pluck('id_producto')->all();

        // Stock actual (hoy) de variantes por producto
        $stockVarHoy = DB::table('variantes_producto')
            ->where('activo', true)
            ->whereIn('id_producto', $ids)
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('SUM(stock_actual) as total'))
            ->pluck('total', 'id_producto');

        // Unidades vendidas desde $t hasta hoy (para "revertir" el stock hacia atrás)
        $ventasDesdeT = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->join('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->whereIn('vp.id_producto', $ids)
            ->where('v.fecha_hora', '>', $t)
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada')
            ->groupBy('vp.id_producto')
            ->select('vp.id_producto', DB::raw('SUM(dv.cantidad) as total'))
            ->pluck('total', 'vp.id_producto');

        // Unidades compradas desde $t hasta hoy (para restarlas y volver al nivel de $t)
        $comprasDesdeT = DB::table('detalle_compras as dc')
            ->join('compras as c', 'c.id_compra', '=', 'dc.id_compra')
            ->whereIn('dc.id_producto', $ids)
            ->where('c.fecha_compra', '>', $t)
            ->groupBy('dc.id_producto')
            ->select('dc.id_producto', DB::raw('SUM(dc.cantidad) as total'))
            ->pluck('total', 'dc.id_producto');

        // Piezas únicas: ingresadas hasta $t
        $piezasIngresadasHastaT = DB::table('piezas_unicas')
            ->whereIn('id_producto', $ids)
            ->where('fecha_ingreso', '<=', $t)
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'id_producto');

        // Piezas únicas: ya vendidas a esa fecha
        $piezasVendidasHastaT = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->join('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->whereIn('pu.id_producto', $ids)
            ->where('v.fecha_hora', '<=', $t)
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada')
            ->groupBy('pu.id_producto')
            ->select('pu.id_producto', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'pu.id_producto');

        $stockBajo = 0;
        $agotados  = 0;

        foreach ($productos as $p) {
            if ($p->tipo_manejo === 'stock') {
                $actual        = (int) ($stockVarHoy[$p->id_producto] ?? 0);
                $vendidoDesdeT = (int) ($ventasDesdeT[$p->id_producto] ?? 0);
                $compradoDesdeT= (int) ($comprasDesdeT[$p->id_producto] ?? 0);
                $stockT = max(0, $actual + $vendidoDesdeT - $compradoDesdeT);
            } else {
                $ingresadas = (int) ($piezasIngresadasHastaT[$p->id_producto] ?? 0);
                $vendidas   = (int) ($piezasVendidasHastaT[$p->id_producto] ?? 0);
                $stockT = max(0, $ingresadas - $vendidas);
            }

            $minimo = (int) ($p->stock_minimo ?? 0);

            if ($stockT === 0) {
                $agotados++;
            } elseif ($minimo > 0 && $stockT <= $minimo) {
                $stockBajo++;
            }
        }

        return ['stock_bajo' => $stockBajo, 'agotados' => $agotados];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 2. OBTENCIÓN DE DONUTS
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerDonuts(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        return [
            'por_tipo_manejo'          => $this->obtenerDonutTipoManejo($inicio, $fin, $idInventario),
            'por_categoria'            => $this->obtenerDonutCategoria($inicio, $fin, $idInventario),
            'por_marca'                => $this->obtenerDonutMarca($inicio, $fin, $idInventario),
            'estado_piezas'            => $this->obtenerDonutEstadoPiezas($idInventario),
            'distribucion_talla_color' => $this->obtenerDistribucionTallaColor($idInventario),
        ];
    }

    private function obtenerDonutTipoManejo(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        $qProd = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true);

        if ($idInventario) $qProd->where('ci.id_inventario', $idInventario);

        $conteoProductos = $qProd
            ->groupBy('p.tipo_manejo')
            ->select('p.tipo_manejo', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'p.tipo_manejo');

        $totalProductos = (int) array_sum($conteoProductos->toArray());

        $ingresosQuery = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($idInventario) {
            $ingresosQuery->where('ci.id_inventario', $idInventario);
        }

        if ($inicio && $fin) {
            $ingresosQuery->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $ingresosPorTipo = $ingresosQuery
            ->groupBy('p.tipo_manejo')
            ->select('p.tipo_manejo', DB::raw('SUM(dv.subtotal) as total_ingresos'))
            ->pluck('total_ingresos', 'p.tipo_manejo');

        $totalIngresos = (float) array_sum($ingresosPorTipo->toArray());

        $tipos = ['pieza_unica' => 'Pieza Única', 'stock' => 'Por Stock'];
        $items = [];
        $idx = 0;

        foreach ($tipos as $key => $label) {
            $cnt = (int) ($conteoProductos[$key] ?? 0);
            $ing = (float) ($ingresosPorTipo[$key] ?? 0);

            $items[] = [
                'key'               => $key,
                'label'             => $label,
                'count'             => $cnt,
                'percent_productos' => $totalProductos > 0 ? round(($cnt / $totalProductos) * 100, 1) : 0,
                'ingresos'          => $ing,
                'percent_ingresos'  => $totalIngresos > 0 ? round(($ing / $totalIngresos) * 100, 1) : 0,
                'color'             => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        return $items;
    }

    private function obtenerDonutCategoria(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        $qProd = DB::table('productos as p')
            ->join('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true);

        if ($idInventario) {
            $qProd->where('c.id_inventario', $idInventario);
        }

        $categorias = $qProd
            ->groupBy('c.id_categoria', 'c.nombre')
            ->select('c.id_categoria', 'c.nombre', DB::raw('COUNT(p.id_producto) as total_productos'))
            ->get();

        $totalProductos = (int) array_sum($categorias->pluck('total_productos')->toArray());

        $ingresosQuery = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($idInventario) {
            $ingresosQuery->where('c.id_inventario', $idInventario);
        }

        if ($inicio && $fin) {
            $ingresosQuery->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $ingresosMap = $ingresosQuery
            ->groupBy('p.id_categoria')
            ->select('p.id_categoria', DB::raw('SUM(dv.subtotal) as total_ingresos'))
            ->pluck('total_ingresos', 'p.id_categoria');

        $totalIngresos = (float) array_sum($ingresosMap->toArray());

        $items = [];
        $idx = 0;

        foreach ($categorias as $cat) {
            $cnt = (int) $cat->total_productos;
            $ing = (float) ($ingresosMap[$cat->id_categoria] ?? 0);

            $items[] = [
                'id_categoria'      => $cat->id_categoria,
                'nombre'            => $cat->nombre,
                'count'             => $cnt,
                'percent_productos' => $totalProductos > 0 ? round(($cnt / $totalProductos) * 100, 1) : 0,
                'ingresos'          => $ing,
                'percent_ingresos'  => $totalIngresos > 0 ? round(($ing / $totalIngresos) * 100, 1) : 0,
                'color'             => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        return $items;
    }

    private function obtenerDonutMarca(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        $qProd = DB::table('productos as p')
            ->leftJoin('marca_p as m', 'm.id_marca', '=', 'p.id_marca')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->where('p.activo', true);

        if ($idInventario) {
            $qProd->where('c.id_inventario', $idInventario);
        }

        $marcas = $qProd
            ->groupBy('p.id_marca', 'm.nombre')
            ->select('p.id_marca', DB::raw("COALESCE(m.nombre, 'Sin marca') as nombre"), DB::raw('COUNT(p.id_producto) as total_productos'))
            ->get();

        $totalProductos = (int) array_sum($marcas->pluck('total_productos')->toArray());

        $ingresosQuery = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($idInventario) {
            $ingresosQuery->where('c.id_inventario', $idInventario);
        }

        if ($inicio && $fin) {
            $ingresosQuery->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $ingresosMap = $ingresosQuery
            ->groupBy('p.id_marca')
            ->select('p.id_marca', DB::raw('SUM(dv.subtotal) as total_ingresos'))
            ->pluck('total_ingresos', 'p.id_marca');

        $totalIngresos = (float) array_sum($ingresosMap->toArray());

        $items = [];
        $idx = 0;

        foreach ($marcas as $mar) {
            $cnt = (int) $mar->total_productos;
            $ing = (float) ($ingresosMap[$mar->id_marca] ?? 0);

            $items[] = [
                'id_marca'          => $mar->id_marca,
                'nombre'            => $mar->nombre,
                'count'             => $cnt,
                'percent_productos' => $totalProductos > 0 ? round(($cnt / $totalProductos) * 100, 1) : 0,
                'ingresos'          => $ing,
                'percent_ingresos'  => $totalIngresos > 0 ? round(($ing / $totalIngresos) * 100, 1) : 0,
                'color'             => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        return $items;
    }

    private function obtenerDonutEstadoPiezas(?int $idInventario = null): array
    {
        $q = DB::table('piezas_unicas as pu')
            ->join('productos as p', 'p.id_producto', '=', 'pu.id_producto')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->whereNotIn('pu.estado', ['vendida', 'baja']);

        if ($idInventario) {
            $q->where('c.id_inventario', $idInventario);
        }

        $estados = $q
            ->groupBy('pu.estado')
            ->select('pu.estado', DB::raw('COUNT(*) as total'))
            ->get();

        $totalPiezas = (int) array_sum($estados->pluck('total')->toArray());

        $labels = [
            'disponible'       => 'Disponible',
            'reservada'        => 'Reservada',
            'vendida'          => 'Vendida',
            'alquilada'        => 'Alquilada',
            'en_mantenimiento' => 'En Mantenimiento',
            'baja'             => 'Baja',
        ];

        $items = [];
        $idx = 0;

        foreach ($estados as $est) {
            $cnt = (int) $est->total;
            $items[] = [
                'estado'  => $est->estado,
                'label'   => $labels[$est->estado] ?? ucfirst($est->estado),
                'count'   => $cnt,
                'percent' => $totalPiezas > 0 ? round(($cnt / $totalPiezas) * 100, 1) : 0,
                'color'   => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        return $items;
    }

    private function obtenerDistribucionTallaColor(?int $idInventario = null): array
    {
        // 1. Tallas
        $qPiezas = DB::table('piezas_unicas as pu')
            ->join('tallas as t', 't.id_talla', '=', 'pu.id_talla')
            ->join('productos as p', 'p.id_producto', '=', 'pu.id_producto')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->whereNotIn('pu.estado', ['vendida', 'baja']);
        if ($idInventario) $qPiezas->where('c.id_inventario', $idInventario);

        $tallasPiezas = $qPiezas
            ->groupBy('t.id_talla', 't.valor')
            ->select('t.id_talla', 't.valor', DB::raw('COUNT(*) as total'))
            ->get();

        $qVar = DB::table('variantes_producto as vp')
            ->join('tallas as t', 't.id_talla', '=', 'vp.id_talla')
            ->join('productos as p', 'p.id_producto', '=', 'vp.id_producto')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->where('vp.activo', true);
        if ($idInventario) $qVar->where('c.id_inventario', $idInventario);

        $tallasVariantes = $qVar
            ->groupBy('t.id_talla', 't.valor')
            ->select('t.id_talla', 't.valor', DB::raw('COUNT(*) as total'))
            ->get();


        $tallasMap = [];
        foreach ($tallasPiezas as $tp) {
            $key = $tp->id_talla;
            if (!isset($tallasMap[$key])) {
                $tallasMap[$key] = ['valor' => $tp->valor, 'count' => 0];
            }
            $tallasMap[$key]['count'] += (int) $tp->total;
        }
        foreach ($tallasVariantes as $tv) {
            $key = $tv->id_talla;
            if (!isset($tallasMap[$key])) {
                $tallasMap[$key] = ['valor' => $tv->valor, 'count' => 0];
            }
            $tallasMap[$key]['count'] += (int) $tv->total;
        }

        $totalTallas = array_sum(array_column($tallasMap, 'count'));
        $tallasItems = [];
        $idx = 0;
        foreach ($tallasMap as $item) {
            $cnt = $item['count'];
            $tallasItems[] = [
                'label'   => $item['valor'],
                'count'   => $cnt,
                'percent' => $totalTallas > 0 ? round(($cnt / $totalTallas) * 100, 1) : 0,
                'color'   => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        // 2. Colores
        $qColP = DB::table('piezas_unicas as pu')
            ->join('colores as c', 'c.id_color', '=', 'pu.id_color')
            ->join('productos as p', 'p.id_producto', '=', 'pu.id_producto')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->whereNotIn('pu.estado', ['vendida', 'baja']);
        if ($idInventario) $qColP->where('ci.id_inventario', $idInventario);

        $coloresPiezas = $qColP
            ->groupBy('c.id_color', 'c.nombre', 'c.codigo_hex')
            ->select('c.id_color', 'c.nombre', 'c.codigo_hex', DB::raw('COUNT(*) as total'))
            ->get();

        $qColV = DB::table('variantes_producto as vp')
            ->join('colores as c', 'c.id_color', '=', 'vp.id_color')
            ->join('productos as p', 'p.id_producto', '=', 'vp.id_producto')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('vp.activo', true);
        if ($idInventario) $qColV->where('ci.id_inventario', $idInventario);

        $coloresVariantes = $qColV
            ->groupBy('c.id_color', 'c.nombre', 'c.codigo_hex')
            ->select('c.id_color', 'c.nombre', 'c.codigo_hex', DB::raw('COUNT(*) as total'))
            ->get();


        $coloresMap = [];
        foreach ($coloresPiezas as $cp) {
            $key = $cp->id_color;
            if (!isset($coloresMap[$key])) {
                $coloresMap[$key] = ['nombre' => $cp->nombre, 'hex' => $cp->codigo_hex, 'count' => 0];
            }
            $coloresMap[$key]['count'] += (int) $cp->total;
        }
        foreach ($coloresVariantes as $cv) {
            $key = $cv->id_color;
            if (!isset($coloresMap[$key])) {
                $coloresMap[$key] = ['nombre' => $cv->nombre, 'hex' => $cv->codigo_hex, 'count' => 0];
            }
            $coloresMap[$key]['count'] += (int) $cv->total;
        }

        $totalColores = array_sum(array_column($coloresMap, 'count'));
        $coloresItems = [];
        $idx = 0;
        foreach ($coloresMap as $item) {
            $cnt = $item['count'];
            $coloresItems[] = [
                'label'      => $item['nombre'],
                'color_hex'  => $item['hex'],
                'count'      => $cnt,
                'percent'    => $totalColores > 0 ? round(($cnt / $totalColores) * 100, 1) : 0,
                'color'      => self::DONUT_COLORS[$idx++ % count(self::DONUT_COLORS)],
            ];
        }

        return [
            'tallas'  => $tallasItems,
            'colores' => $coloresItems,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 3. TOP PRODUCTOS
    // ──────────────────────────────────────────────────────────────────────────


    private function obtenerTopProductos(?Carbon $inicio, ?Carbon $fin, ?int $idInventario = null): array
    {
        $q = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->join('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->leftJoin('fotos_producto as fp', function ($join) {
                $join->on('fp.id_producto', '=', 'p.id_producto')
                    ->where('fp.es_principal', '=', true);
            })
            ->where('p.activo', true)
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($idInventario) {
            $q->where('c.id_inventario', $idInventario);
        }

        if ($inicio && $fin) {
            $q->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $rows = $q->groupBy('p.id_producto', 'p.nombre_p', 'p.tipo_manejo', 'c.nombre', 'fp.url')
            ->select(
                'p.id_producto',
                'p.nombre_p as nombre',
                'p.tipo_manejo',
                'c.nombre as categoria',
                'fp.url as thumbnail_url',
                DB::raw('SUM(dv.cantidad) as unidades_vendidas'),
                DB::raw('SUM(dv.subtotal) as ingresos'),
                DB::raw('SUM(CASE WHEN dv.costo_unitario IS NOT NULL THEN (dv.precio_unitario - dv.costo_unitario) * dv.cantidad ELSE 0 END) as utilidad'),
                DB::raw('SUM(CASE WHEN dv.costo_unitario IS NULL THEN dv.cantidad ELSE 0 END) as unidades_sin_costo')
            )
            ->get();

        $items = [];
        foreach ($rows as $r) {
            $ing = (float) $r->ingresos;
            $uti = (float) $r->utilidad;
            $items[] = [
                'id_producto'        => $r->id_producto,
                'nombre'             => $r->nombre,
                'tipo_manejo'        => $r->tipo_manejo,
                'categoria'          => $r->categoria,
                'thumbnail_url'      => $r->thumbnail_url,
                'unidades_vendidas'  => (int) $r->unidades_vendidas,
                'ingresos'           => $ing,
                'utilidad'           => $uti,
                'margen_pct'         => $ing > 0 ? round(($uti / $ing) * 100, 2) : 0.0,
                'margen_confiable'   => ((int) $r->unidades_sin_costo) === 0,
            ];
        }

        $byIngresos = $items;
        usort($byIngresos, fn($a, $b) => $b['ingresos'] <=> $a['ingresos']);

        $byUtilidad = $items;
        usort($byUtilidad, fn($a, $b) => $b['utilidad'] <=> $a['utilidad']);

        $byUnidades = $items;
        usort($byUnidades, fn($a, $b) => $b['unidades_vendidas'] <=> $a['unidades_vendidas']);

        $byMargen = $items;
        usort($byMargen, fn($a, $b) => $b['margen_pct'] <=> $a['margen_pct']);

        return [
            'por_ingresos' => array_slice($byIngresos, 0, 10),
            'por_utilidad' => array_slice($byUtilidad, 0, 10),
            'por_unidades' => array_slice($byUnidades, 0, 10),
            'por_margen'   => array_slice($byMargen, 0, 10),
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 4. ALERTAS DE STOCK
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerAlertasStock(?int $idInventario = null): array
    {
        $stocks = $this->calcularStocksProductosActivos($idInventario);

        $alertasIds = [];
        foreach ($stocks as $id => $st) {
            if (in_array($st['estado_stock'], ['bajo', 'agotado'], true)) {
                $alertasIds[] = $id;
            }
        }

        if (empty($alertasIds)) {
            return [];
        }

        $query = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->leftJoin('fotos_producto as fp', function ($join) {
                $join->on('fp.id_producto', '=', 'p.id_producto')
                    ->where('fp.es_principal', '=', true);
            })
            ->whereIn('p.id_producto', $alertasIds);

        if ($idInventario) {
            $query->where('c.id_inventario', $idInventario);
        }

        $productos = $query->select('p.id_producto', 'p.nombre_p as nombre', 'p.codigo_barras', 'p.tipo_manejo', 'c.nombre as categoria', 'fp.url as thumbnail_url')
            ->get();

        $alertas = [];
        foreach ($productos as $p) {
            $st = $stocks[$p->id_producto];
            $alertas[] = [
                'id_producto'   => $p->id_producto,
                'nombre'        => $p->nombre,
                'codigo_barras' => $p->codigo_barras,
                'tipo_manejo'   => $p->tipo_manejo,
                'categoria'     => $p->categoria,
                'thumbnail_url' => $p->thumbnail_url,
                'stock_actual'  => $st['stock_actual'],
                'stock_minimo'  => $st['stock_minimo'],
                'estado_stock'  => $st['estado_stock'],
            ];
        }

        return $alertas;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 5. TABLA PAGINADA DE CATÁLOGO CON EXPANDIBLE (paginación 100% SQL)
    // ──────────────────────────────────────────────────────────────────────────


    private function obtenerTabla(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $idInv = !empty($filtros['id_inventario'])
            ? (int) $filtros['id_inventario']
            : (!empty($filtros['id_categoria']) ? (int) $filtros['id_categoria'] : null);

        // Subquery: stock agregado de variantes (tipo_manejo = 'stock')
        $stockVariantesSub = DB::table('variantes_producto')
            ->where('activo', true)
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('SUM(stock_actual) as total_stock'));

        // Subquery: piezas disponibles (tipo_manejo = 'pieza_unica')
        $piezasDisponiblesSub = DB::table('piezas_unicas')
            ->where('estado', 'disponible')
            ->groupBy('id_producto')
            ->select('id_producto', DB::raw('COUNT(*) as total_piezas'));

        // Subquery: métricas de venta del período por producto
        $ventasSub = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp2', 'vp2.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu2', 'pu2.id_pieza', '=', 'dv.id_pieza')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->where('v.estado', '!=', 'anulada');

        if ($inicio && $fin) {
            $ventasSub->whereBetween('v.fecha_hora', [$inicio, $fin]);
        }

        $ventasSub = $ventasSub
            ->groupBy(DB::raw('COALESCE(vp2.id_producto, pu2.id_producto)'))
            ->select(
                DB::raw('COALESCE(vp2.id_producto, pu2.id_producto) as id_producto'),
                DB::raw('SUM(dv.cantidad) as unidades_vendidas'),
                DB::raw('SUM(dv.subtotal) as ingresos'),
                DB::raw('SUM(CASE WHEN dv.costo_unitario IS NOT NULL THEN (dv.precio_unitario - dv.costo_unitario) * dv.cantidad ELSE 0 END) as utilidad'),
                DB::raw('SUM(CASE WHEN dv.costo_unitario IS NULL THEN dv.cantidad ELSE 0 END) as unidades_sin_costo')
            );

        $inner = DB::table('productos as p')
            ->leftJoin('categoria_inventarios as c', 'c.id_categoria', '=', 'p.id_categoria')
            ->leftJoin('marca_p as m', 'm.id_marca', '=', 'p.id_marca')
            ->leftJoin('fotos_producto as fp', function ($join) {
                $join->on('fp.id_producto', '=', 'p.id_producto')
                    ->where('fp.es_principal', '=', true);
            })
            ->leftJoinSub($stockVariantesSub, 'sv', 'sv.id_producto', '=', 'p.id_producto')
            ->leftJoinSub($piezasDisponiblesSub, 'pd', 'pd.id_producto', '=', 'p.id_producto')
            ->leftJoinSub($ventasSub, 'vt', 'vt.id_producto', '=', 'p.id_producto')
            ->where('p.activo', true);

        if (!empty($filtros['buscar'])) {
            $buscar = trim($filtros['buscar']);
            $inner->where(function ($sub) use ($buscar) {
                $sub->where('p.nombre_p', 'ILIKE', "%{$buscar}%")
                    ->orWhere('p.codigo_barras', 'ILIKE', "%{$buscar}%");
            });
        }

        if (!empty($filtros['tipo_manejo']) && $filtros['tipo_manejo'] !== 'todos') {
            $inner->where('p.tipo_manejo', $filtros['tipo_manejo']);
        }

        if ($idInv) {
            $inner->where('c.id_inventario', $idInv);
        }

        if (!empty($filtros['id_marca'])) {
            $inner->where('p.id_marca', $filtros['id_marca']);
        }

        $stockActualExpr = "CASE WHEN p.tipo_manejo = 'stock' THEN COALESCE(sv.total_stock, 0) ELSE COALESCE(pd.total_piezas, 0) END";

        $inner->select(
            'p.id_producto',
            'p.nombre_p as nombre',
            'p.codigo_barras',
            'p.tipo_manejo',
            DB::raw('p.precio_venta_base as precio_venta'),
            'p.stock_minimo',
            'p.creado_en',
            'c.nombre as categoria',
            'm.nombre as marca',
            'fp.url as thumbnail_url',
            DB::raw("{$stockActualExpr} as stock_actual"),
            DB::raw("
                CASE
                    WHEN ({$stockActualExpr}) = 0 THEN 'agotado'
                    WHEN p.stock_minimo > 0 AND ({$stockActualExpr}) <= p.stock_minimo THEN 'bajo'
                    ELSE 'normal'
                END as estado_stock
            "),
            DB::raw('COALESCE(vt.unidades_vendidas, 0) as unidades_vendidas'),
            DB::raw('COALESCE(vt.ingresos, 0) as ingresos'),
            DB::raw('COALESCE(vt.utilidad, 0) as utilidad'),
            DB::raw('COALESCE(vt.unidades_sin_costo, 0) as unidades_sin_costo'),
            DB::raw('CASE WHEN COALESCE(vt.ingresos, 0) > 0 THEN ROUND((COALESCE(vt.utilidad, 0) / vt.ingresos) * 100, 2) ELSE 0 END as margen_pct')
        );

        $outer = DB::query()->fromSub($inner, 'pc');

        if (!empty($filtros['estado_stock']) && $filtros['estado_stock'] !== 'todos') {
            $outer->where('estado_stock', $filtros['estado_stock']);
        }

        $sortBy  = $filtros['sort_by'] ?? 'nombre';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'asc');
        if (!in_array($sortBy, self::SORT_WHITELIST, true)) {
            $sortBy = 'nombre';
        }
        if (!in_array($sortDir, ['asc', 'desc'], true)) {
            $sortDir = 'asc';
        }

        $total = (clone $outer)->count();

        $perPage  = max(1, min((int) ($filtros['per_page'] ?? 15), 200));
        $page     = max(1, (int) ($filtros['page'] ?? 1));
        $lastPage = max(1, (int) ceil($total / $perPage));

        $rows = $outer
            ->orderBy($sortBy, $sortDir)
            ->skip(($page - 1) * $perPage)
            ->take($perPage)
            ->get();

        $items = [];
        foreach ($rows as $p) {
            $desglose = $this->obtenerDesgloseProducto($p->id_producto, $p->tipo_manejo);

            $items[] = [
                'id_producto'       => $p->id_producto,
                'thumbnail_url'     => $p->thumbnail_url,
                'nombre'            => $p->nombre,
                'codigo_barras'     => $p->codigo_barras,
                'categoria'         => $p->categoria ?? 'Sin categoría',
                'marca'             => $p->marca ?? 'Sin marca',
                'tipo_manejo'       => $p->tipo_manejo,
                'stock_actual'      => (int) $p->stock_actual,
                'stock_minimo'      => (int) $p->stock_minimo,
                'estado_stock'      => $p->estado_stock,
                'precio_venta'      => (float) $p->precio_venta,
                'unidades_vendidas' => (int) $p->unidades_vendidas,
                'ingresos'          => (float) $p->ingresos,
                'utilidad'          => (float) $p->utilidad,
                'margen_pct'        => (float) $p->margen_pct,
                'margen_confiable'  => ((int) $p->unidades_sin_costo) === 0,
                'variantes_piezas'  => $desglose,
                'creado_en'         => $p->creado_en,
            ];
        }

        return [
            'data' => $items,
            'meta' => [
                'total'     => $total,
                'page'      => $page,
                'per_page'  => $perPage,
                'last_page' => $lastPage,
            ],
        ];
    }

    private function obtenerDesgloseProducto(int $idProducto, string $tipoManejo): array
    {
        if ($tipoManejo === 'stock') {
            $rows = DB::table('variantes_producto as v')
                ->leftJoin('tallas as t', 't.id_talla', '=', 'v.id_talla')
                ->leftJoin('colores as c', 'c.id_color', '=', 'v.id_color')
                ->where('v.id_producto', $idProducto)
                ->where('v.activo', true)
                ->select(
                    'v.id_variante as id',
                    'v.codigo_barra',
                    'v.stock_actual',
                    'v.precio_venta',
                    't.valor as talla',
                    'c.nombre as color',
                    'c.codigo_hex'
                )
                ->get();

            return $rows->map(fn($r) => [
                'id'           => $r->id,
                'codigo_barra' => $r->codigo_barra,
                'talla'        => $r->talla ?? 'N/A',
                'color'        => $r->color ?? 'N/A',
                'codigo_hex'   => $r->codigo_hex,
                'stock_actual' => (int) $r->stock_actual,
                'precio_venta' => (float) ($r->precio_venta ?? 0),
            ])->toArray();
        } else {
            $rows = DB::table('piezas_unicas as pu')
                ->leftJoin('tallas as t', 't.id_talla', '=', 'pu.id_talla')
                ->leftJoin('colores as c', 'c.id_color', '=', 'pu.id_color')
                ->where('pu.id_producto', $idProducto)
                ->select(
                    'pu.id_pieza as id',
                    'pu.codigo_barra',
                    'pu.estado',
                    'pu.precio_venta',
                    'pu.precio_alquiler',
                    'pu.notas',
                    't.valor as talla',
                    'c.nombre as color',
                    'c.codigo_hex'
                )
                ->get();

            $labelsEstado = [
                'disponible'       => 'Disponible',
                'reservada'        => 'Reservada',
                'vendida'          => 'Vendida',
                'alquilada'        => 'Alquilada',
                'en_mantenimiento' => 'En Mantenimiento',
                'baja'             => 'Baja',
            ];

            return $rows->map(fn($r) => [
                'id'              => $r->id,
                'codigo_barra'    => $r->codigo_barra,
                'estado'          => $r->estado,
                'estado_label'    => $labelsEstado[$r->estado] ?? ucfirst($r->estado),
                'talla'           => $r->talla ?? 'N/A',
                'color'           => $r->color ?? 'N/A',
                'codigo_hex'      => $r->codigo_hex,
                'precio_venta'    => (float) ($r->precio_venta ?? 0),
                'precio_alquiler' => (float) ($r->precio_alquiler ?? 0),
                'notas'           => $r->notas,
            ])->toArray();
        }
    }
}