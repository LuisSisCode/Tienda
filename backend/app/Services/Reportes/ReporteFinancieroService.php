<?php

namespace App\Services\Reportes;

use App\Services\Concerns\FiltroFechaTrait;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ReporteFinancieroService
 *
 * Servicio de analítica y reporte financiero (P&L / Libro de Caja v2).
 * Consulta directamente las vistas SQL de la BD (vw_libro_caja, vw_movimientos_por_categoria,
 * vw_resumen_financiero_mensual) evitando casts Eloquent automáticos.
 */
class ReporteFinancieroService
{
    use FiltroFechaTrait;

    /**
     * Paleta de colores para categorías de egresos.
     */
    private const CATEGORY_COLORS = [
        '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
        '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef',
    ];

    /**
     * Genera el payload estructurado para el reporte financiero.
     */
    public function obtener(array $filtros): array
    {
        [$inicio, $fin] = $this->resolverRango($filtros);
        $rangoAnterior  = $this->resolverRangoAnterior($filtros);

        $kpis                   = $this->calcularKpis($inicio, $fin, $rangoAnterior);
        $gastosPorCategoria     = $this->obtenerGastosPorCategoria($inicio, $fin);
        $evolucionMensual       = $this->obtenerEvolucionMensual($inicio, $fin);
        $tabla                  = $this->obtenerTabla($inicio, $fin, $filtros);
        $capitalSnapshot        = $this->calcularCapitalSnapshot();

        return [
            'moneda' => config('app.currency_symbol', 'Bs'),
            'periodo' => [
                'clave'  => $filtros['periodo'] ?? 'este_mes',
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio ? $inicio->toDateString() : null,
                'fin'    => $fin ? $fin->toDateString() : null,
            ],
            'kpis' => $kpis,
            'capital_snapshot' => $capitalSnapshot,
            'donuts' => [
                'gastos_por_categoria' => $gastosPorCategoria,
                'ingresos_por_origen'  => $this->obtenerIngresosPorOrigen($inicio, $fin),
            ],
            'resumen_lateral' => [
                'total_ingresos' => $kpis['total_ingresos']['valor'],
                'total_gastos'   => $kpis['total_gastos']['valor'],
                'balance_neto'   => $kpis['balance_neto']['valor'],
            ],
            'evolucion_mensual' => $evolucionMensual,
            'tabla'             => $tabla,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // SNAPSHOT PATRIMONIAL (No sujeto al filtro de fechas)
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularCapitalSnapshot(): array
    {
        // 1. Saldo Líquido Histórico (todo el efectivo en caja)
        $ingresosHistoricos = (float) DB::table('vw_libro_caja')->where('tipo', 'ingreso')->sum('monto');
        $egresosHistoricos  = (float) DB::table('vw_libro_caja')->where('tipo', 'egreso')->sum('monto');
        $saldoLiquidoCaja = $ingresosHistoricos - $egresosHistoricos;

        // 2. Conteo de productos sin costo registrado
        $productosSinCosto = DB::table('productos')
            ->where('activo', true)
            ->where(function ($q) {
                $q->whereNull('precio_compra')
                  ->orWhere('precio_compra', '<=', 0);
            })
            ->count();

        // 3. Valor del Inventario (Costo y Venta)
        
        // A) Variantes (tipo_manejo = 'stock')
        $variantes = DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('productos.tipo_manejo', 'stock')
            ->where('variantes_producto.activo', true)
            ->selectRaw('
                SUM(variantes_producto.stock_actual * COALESCE(productos.precio_compra, 0)) as total_costo,
                SUM(variantes_producto.stock_actual * COALESCE(variantes_producto.precio_venta, productos.precio_venta_base)) as total_venta
            ')->first();

        // B) Piezas Únicas (tipo_manejo = 'pieza_unica')
        $piezas = DB::table('piezas_unicas')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('productos.tipo_manejo', 'pieza_unica')
            ->whereIn('piezas_unicas.estado', ['disponible', 'reservada', 'alquilada', 'en_mantenimiento'])
            ->selectRaw('
                SUM(COALESCE(productos.precio_compra, 0)) as total_costo,
                SUM(COALESCE(piezas_unicas.precio_venta, productos.precio_venta_base)) as total_venta
            ')->first();

        // PostgreSQL devuelve null en SUM() sin filas.
        $hasInventory = ($variantes->total_costo !== null) || ($piezas->total_costo !== null);
        
        $valorCosto = null;
        $valorVenta = null;
        $capitalTotalCosto = null;

        if ($hasInventory) {
            $valorCosto = (float) $variantes->total_costo + (float) $piezas->total_costo;
            $valorVenta = (float) $variantes->total_venta + (float) $piezas->total_venta;
            $capitalTotalCosto = $saldoLiquidoCaja + $valorCosto;
        }

        return [
            'fecha_calculo' => Carbon::now()->format('d/m/Y H:i'),
            'saldo_liquido_caja' => round($saldoLiquidoCaja, 2),
            'valor_inventario_costo' => $valorCosto !== null ? round($valorCosto, 2) : null,
            'valor_inventario_venta' => $valorVenta !== null ? round($valorVenta, 2) : null,
            'capital_total_tienda' => $capitalTotalCosto !== null ? round($capitalTotalCosto, 2) : null,
            'productos_sin_costo' => $productosSinCosto,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // KPIS Y VARIACIONES
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularKpis(?Carbon $inicio, ?Carbon $fin, ?array $rangoAnterior): array
    {
        // Rango Actual (Excluye garantías en custodia: no constituyen ganancia ni costo operativo)
        $qActualIngresos = DB::table('vw_libro_caja')
            ->where('tipo', 'ingreso')
            ->where('categoria', 'NOT ILIKE', '%garant%');
        $qActualGastos   = DB::table('vw_libro_caja')
            ->where('tipo', 'egreso')
            ->where('categoria', 'NOT ILIKE', '%garant%')
            // REGLA DE NEGOCIO: Los gastos no incluyen retiros personales del dueño
            ->where(function ($sub) {
                $sub->whereNull('clasificacion')
                    ->orWhere('clasificacion', '!=', 'retiro_personal');
            });

        // KPI Informativo: Retiros Personales
        $qActualRetiros = DB::table('vw_libro_caja')
            ->where('tipo', 'egreso')
            ->where('clasificacion', 'retiro_personal');

        $this->aplicarFiltroFecha($qActualIngresos, 'fecha', $inicio, $fin);
        $this->aplicarFiltroFecha($qActualGastos, 'fecha', $inicio, $fin);
        $this->aplicarFiltroFecha($qActualRetiros, 'fecha', $inicio, $fin);

        $totalIngresos = (float) $qActualIngresos->sum('monto');
        $totalGastos   = (float) $qActualGastos->sum('monto');
        $totalRetiros  = (float) $qActualRetiros->sum('monto');
        $balanceNeto   = $totalIngresos - $totalGastos;
        $margen        = $totalIngresos > 0 ? round(($balanceNeto / $totalIngresos) * 100, 2) : 0.0;

        // Rango Anterior
        $varIngresos = null;
        $varGastos   = null;
        $varBalance  = null;
        $varMargen   = null;
        $varRetiros  = null;

        if ($rangoAnterior) {
            [$inicioPrev, $finPrev] = $rangoAnterior;

            $qPrevIngresos = DB::table('vw_libro_caja')
                ->where('tipo', 'ingreso')
                ->where('categoria', 'NOT ILIKE', '%garant%');
            $qPrevGastos   = DB::table('vw_libro_caja')
                ->where('tipo', 'egreso')
                ->where('categoria', 'NOT ILIKE', '%garant%')
                ->where(function ($sub) {
                    $sub->whereNull('clasificacion')
                        ->orWhere('clasificacion', '!=', 'retiro_personal');
                });
            $qPrevRetiros = DB::table('vw_libro_caja')
                ->where('tipo', 'egreso')
                ->where('clasificacion', 'retiro_personal');

            $this->aplicarFiltroFecha($qPrevIngresos, 'fecha', $inicioPrev, $finPrev);
            $this->aplicarFiltroFecha($qPrevGastos, 'fecha', $inicioPrev, $finPrev);
            $this->aplicarFiltroFecha($qPrevRetiros, 'fecha', $inicioPrev, $finPrev);

            $prevIngresos = (float) $qPrevIngresos->sum('monto');
            $prevGastos   = (float) $qPrevGastos->sum('monto');
            $prevRetiros  = (float) $qPrevRetiros->sum('monto');
            $prevBalance  = $prevIngresos - $prevGastos;
            $prevMargen   = $prevIngresos > 0 ? round(($prevBalance / $prevIngresos) * 100, 2) : 0.0;

            $varIngresos = $prevIngresos > 0 ? round((($totalIngresos - $prevIngresos) / $prevIngresos) * 100, 2) : null;
            $varGastos   = $prevGastos > 0 ? round((($totalGastos - $prevGastos) / $prevGastos) * 100, 2) : null;
            $varBalance  = $prevBalance != 0 ? round((($balanceNeto - $prevBalance) / abs($prevBalance)) * 100, 2) : null;
            $varMargen   = $prevMargen != 0 ? round($margen - $prevMargen, 2) : null;
            $varRetiros  = $prevRetiros > 0 ? round((($totalRetiros - $prevRetiros) / $prevRetiros) * 100, 2) : null;
        }

        return [
            'total_ingresos' => [
                'valor'         => round($totalIngresos, 2),
                'variacion_pct' => $varIngresos,
            ],
            'total_gastos' => [
                'valor'         => round($totalGastos, 2),
                'variacion_pct' => $varGastos,
            ],
            'balance_neto' => [
                'valor'         => round($balanceNeto, 2),
                'variacion_pct' => $varBalance,
            ],
            'margen_rentabilidad' => [
                'valor'            => round($margen, 2),
                'variacion_puntos' => $varMargen,
            ],
            'total_retiros' => [
                'valor'         => round($totalRetiros, 2),
                'variacion_pct' => $varRetiros,
            ],
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // DONUT GASTOS POR CATEGORÍA
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerGastosPorCategoria(?Carbon $inicio, ?Carbon $fin): array
    {
        $q = DB::table('vw_libro_caja')
            ->where('tipo', 'egreso')
            // Excluir retiros personales de la dona de gastos del negocio
            ->where(function ($sub) {
                $sub->whereNull('clasificacion')
                    ->orWhere('clasificacion', '!=', 'retiro_personal');
            })
            ->select('categoria', DB::raw('SUM(monto) as monto_total'), DB::raw('COUNT(*) as cantidad'))
            ->groupBy('categoria')
            ->orderByDesc('monto_total');

        $this->aplicarFiltroFecha($q, 'fecha', $inicio, $fin);

        $catRows = $q->get();
        $totalGastosSum = (float) $catRows->sum('monto_total');

        return $catRows->values()->map(function ($r) use ($totalGastosSum) {
            $monto = (float) $r->monto_total;
            $pct   = $totalGastosSum > 0 ? round(($monto / $totalGastosSum) * 100, 1) : 0.0;
            $categoriaNombre = $r->categoria ?? 'Sin Categoría';

            // Fija el color determinístico usando el hash crc32 de la categoría
            $colorIdx = abs(crc32($categoriaNombre)) % count(self::CATEGORY_COLORS);

            return [
                'nombre'  => $categoriaNombre,
                'name'    => $categoriaNombre,
                'monto'   => round($monto, 2),
                'amount'  => round($monto, 2),
                'count'   => (int) $r->cantidad,
                'percent' => $pct,
                'color'   => self::CATEGORY_COLORS[$colorIdx],
            ];
        })->all();
    }

    private function obtenerIngresosPorOrigen(?Carbon $inicio, ?Carbon $fin): array
    {
        $q = DB::table('vw_libro_caja')
            ->where('tipo', 'ingreso')
            ->select('categoria', DB::raw('SUM(monto) as monto_total'), DB::raw('COUNT(*) as cantidad'))
            ->groupBy('categoria')
            ->orderByDesc('monto_total');

        $this->aplicarFiltroFecha($q, 'fecha', $inicio, $fin);

        $catRows = $q->get();
        $totalSum = (float) $catRows->sum('monto_total');

        return $catRows->values()->map(function ($r) use ($totalSum) {
            $monto = (float) $r->monto_total;
            $pct   = $totalSum > 0 ? round(($monto / $totalSum) * 100, 1) : 0.0;
            $categoriaNombre = $r->categoria ?? 'Sin Origen';

            $colorIdx = abs(crc32($categoriaNombre)) % count(self::CATEGORY_COLORS);

            return [
                'nombre'  => $categoriaNombre,
                'name'    => $categoriaNombre,
                'monto'   => round($monto, 2),
                'amount'  => round($monto, 2),
                'count'   => (int) $r->cantidad,
                'percent' => $pct,
                'color'   => self::CATEGORY_COLORS[$colorIdx],
            ];
        })->all();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // EVOLUCIÓN MENSUAL (P&L ÚLTIMOS MESES)
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerEvolucionMensual(?Carbon $inicio, ?Carbon $fin): array
    {
        $q = DB::table('vw_resumen_financiero_mensual');

        // Si hay un rango de fechas definido por el usuario que abarca más de un mes
        if ($inicio && $fin && $inicio->format('Y-m') !== $fin->format('Y-m')) {
            $q->where('mes', '>=', $inicio->copy()->startOfMonth()->toDateString())
              ->where('mes', '<=', $fin->copy()->endOfMonth()->toDateString())
              ->orderBy('mes', 'asc');
            $rows = $q->get();
        } else {
            // Caso por defecto: Últimos 12 meses relativos a hoy invertidos
            $rows = $q->orderBy('mes', 'desc')
              ->limit(12)
              ->get()
              ->reverse()
              ->values();
        }

        return $rows->map(function ($r) {
            $fMes = Carbon::parse($r->mes);
            $ingresos = (float) ($r->ingresos_totales ?? 0);
            $gastos   = (float) (($r->gastos_corrientes ?? 0) + ($r->gastos_no_corrientes ?? 0));
            $utilidad = (float) ($r->utilidad_neta_negocio ?? ($ingresos - $gastos));

            return [
                'mes'           => $r->mes,
                'label'         => ucfirst($fMes->locale('es')->shortMonthName . ' ' . $fMes->format('Y')),
                'ingresos'      => round($ingresos, 2),
                'gastos'        => round($gastos, 2),
                'utilidad_neta' => round($utilidad, 2),
            ];
        })->all();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // TABLA PAGINADA DE MOVIMIENTOS
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerTabla(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $q = DB::table('vw_libro_caja');

        $this->aplicarFiltroFecha($q, 'fecha', $inicio, $fin);

        // Filtro por tipo de movimiento (ingreso / egreso)
        if (!empty($filtros['tipo']) && $filtros['tipo'] !== 'todos') {
            $q->where('tipo', strtolower($filtros['tipo']));
        }

        // Búsqueda por texto (descripción, categoría o ID)
        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $q->where(function ($sub) use ($term) {
                $sub->where('descripcion', 'ILIKE', "%{$term}%")
                    ->orWhere('categoria', 'ILIKE', "%{$term}%")
                    ->orWhereRaw("CAST(id_financiero AS TEXT) ILIKE ?", ["%{$term}%"]);
            });
        }

        // Ordenamiento por columna con whitelist
        $sortBy       = $filtros['sort_by'] ?? 'fecha';
        $sortDir      = strtolower($filtros['sort_dir'] ?? 'desc');
        $allowedSorts = ['fecha', 'monto', 'id_financiero', 'categoria', 'tipo'];

        if (in_array($sortBy, $allowedSorts, true)) {
            $q->orderBy($sortBy, $sortDir);
        } else {
            $q->orderByDesc('fecha');
        }

        $perPage  = max(1, min((int) ($filtros['per_page'] ?? 15), 100));
        $page     = max(1, (int) ($filtros['page'] ?? 1));
        $total    = $q->count();
        $lastPage = max(1, (int) ceil($total / $perPage));

        $rows = $q->skip(($page - 1) * $perPage)->take($perPage)->get();

        $data = $rows->map(function ($r) {
            $f = Carbon::parse($r->fecha);

            $origen = null;
            if ($r->id_venta) {
                $origen = [
                    'tipo'  => 'venta',
                    'label' => "Venta #{$r->id_venta}",
                    'id'    => (int) $r->id_venta,
                ];
            } elseif ($r->id_alquiler) {
                $origen = [
                    'tipo'  => 'alquiler',
                    'label' => "Alquiler #{$r->id_alquiler}",
                    'id'    => (int) $r->id_alquiler,
                ];
            } else {
                $origen = [
                    'tipo'  => 'directo',
                    'label' => 'Movimiento Directo',
                    'id'    => null,
                ];
            }

            return [
                'id_financiero'          => $r->id_financiero,
                'id'                     => "#FIN-{$r->id_financiero}",
                'fecha'                  => $f->toIso8601String(),
                'fecha_formated'         => $f->format('d/m/Y H:i'),
                'categoria'              => $r->categoria ?? 'General',
                'tipo'                   => $r->tipo ?? 'ingreso',
                'clasificacion'          => $r->clasificacion, // Valor real de la BD (puede ser null)
                'clasificacion_faltante' => is_null($r->clasificacion), // Flag booleano para identificar nulos
                'descripcion'            => $r->descripcion ?? 'Sin descripción',
                'monto'                  => (float) $r->monto,
                'signo_monto'            => $r->tipo === 'egreso' ? -abs((float) $r->monto) : abs((float) $r->monto),
                'origen'                 => $origen,
            ];
        })->all();

        return [
            'data' => $data,
            'meta' => [
                'current_page' => $page,
                'per_page'     => $perPage,
                'total'        => $total,
                'last_page'    => $lastPage,
            ],
        ];
    }
}
