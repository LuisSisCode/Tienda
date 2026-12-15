<?php

namespace App\Services\Reportes;

use App\Services\Concerns\FiltroFechaTrait;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ReporteResumenService
 *
 * Servicio de analítica v2 para el Dashboard / Resumen General Ejecutivo.
 */
class ReporteResumenService
{
    use FiltroFechaTrait;

    // Costo estimado de alquiler para el cálculo de utilidades operativas (25%)
    private const ALQUILER_COSTO_ESTIMADO_PCT = 25.0;

    /**
     * Genera la estructura completa para el Reporte de Resumen General Ejecutivo.
     */
    public function obtener(array $filtros): array
    {
        [$inicioActual, $finActual] = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        // 1. Obtener KPIs principales (con variación comparativa respecto al año anterior)
        $kpis = $this->calcularKpis($inicioActual, $finActual, $rangoAnterior, $rangoAnioAnterior);

        // 2. Gráfico de Evolución Comercial Mensual (Ventas vs Alquileres vs Utilidad y Comparativa Año Anterior)
        $evolucion = $this->obtenerEvolucionComercial($inicioActual, $finActual);

        // 3. Top 5 Productos más vendidos/alquilados
        $topProductos = $this->obtenerTopProductos($inicioActual, $finActual);

        // 4. Desempeño por Vendedor
        $desempenoVendedores = $this->obtenerDesempenoVendedores($inicioActual, $finActual);

        return [
            'moneda' => config('app.currency_symbol', 'Bs'),
            'periodo' => [
                'clave'  => $filtros['periodo'] ?? 'este_mes',
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicioActual ? $inicioActual->toDateString() : null,
                'fin'    => $finActual ? $finActual->toDateString() : null,
            ],
            'kpis' => $kpis,
            'evolucion_comercial' => $evolucion,
            'top_productos' => $topProductos,
            'desempeno_vendedores' => $desempenoVendedores,
        ];
    }

    private function calcularKpis(?Carbon $inicio, ?Carbon $fin, ?array $rangoAnterior, ?array $rangoAnioAnterior = null): array
    {
        // Rango Actual
        $qVentas = DB::table('ventas')->whereIn('estado', ['completada', 'devuelta']);
        $qAlquileres = DB::table('alquileres')->where('estado', '!=', 'cancelado');
        $qGastos = DB::table('vw_libro_caja')
            ->where('tipo', 'egreso')
            ->where(function ($sub) {
                $sub->whereNull('clasificacion')
                    ->orWhere('clasificacion', '!=', 'retiro_personal');
            });

        $this->aplicarFiltroFecha($qVentas, 'fecha_hora', $inicio, $fin);
        $this->aplicarFiltroFecha($qAlquileres, 'fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroFecha($qGastos, 'fecha', $inicio, $fin);

        $ventasMonto = (float) $qVentas->sum('total');
        // REGLA DE NEGOCIO: Incluir multas registradas en ingresos por alquiler
        $alquileresMonto = (float) $qAlquileres->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));
        $gastosMonto = (float) $qGastos->sum('monto');

        $ingresosTotal = $ventasMonto + $alquileresMonto;
        $utilidadNeta = $ingresosTotal - $gastosMonto;

        // Conteo de Alquileres Activos (KPI inline)
        $alquileresActivos = DB::table('alquileres')
            ->where('estado', 'activo')
            ->count();

        // Rango Anterior (Período previo inmediato)
        $varIngresos = null;
        $varGastos = null;
        $varUtilidad = null;

        if ($rangoAnterior) {
            [$inicioPrev, $finPrev] = $rangoAnterior;

            $qPrevVentas = DB::table('ventas')->whereIn('estado', ['completada', 'devuelta']);
            $qPrevAlquileres = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $qPrevGastos = DB::table('vw_libro_caja')
                ->where('tipo', 'egreso')
                ->where(function ($sub) {
                    $sub->whereNull('clasificacion')
                        ->orWhere('clasificacion', '!=', 'retiro_personal');
                });

            $this->aplicarFiltroFecha($qPrevVentas, 'fecha_hora', $inicioPrev, $finPrev);
            $this->aplicarFiltroFecha($qPrevAlquileres, 'fecha_alquiler', $inicioPrev, $finPrev);
            $this->aplicarFiltroFecha($qPrevGastos, 'fecha', $inicioPrev, $finPrev);

            $prevVentasMonto = (float) $qPrevVentas->sum('total');
            $prevAlquileresMonto = (float) $qPrevAlquileres->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));
            $prevGastosMonto = (float) $qPrevGastos->sum('monto');

            $prevIngresosTotal = $prevVentasMonto + $prevAlquileresMonto;
            $prevUtilidadNeta = $prevIngresosTotal - $prevGastosMonto;

            $varIngresos = $prevIngresosTotal > 0 ? round((($ingresosTotal - $prevIngresosTotal) / $prevIngresosTotal) * 100, 2) : null;
            $varGastos = $prevGastosMonto > 0 ? round((($gastosMonto - $prevGastosMonto) / $prevGastosMonto) * 100, 2) : null;
            $varUtilidad = $prevUtilidadNeta != 0 ? round((($utilidadNeta - $prevUtilidadNeta) / abs($prevUtilidadNeta)) * 100, 2) : null;
        }

        // Rango del Año Anterior (Year-over-Year / YoY)
        $varAnualIngresos = null;
        $varAnualGastos = null;
        $varAnualUtilidad = null;
        $prevAnioIngresosTotal = 0;
        $prevAnioGastosMonto = 0;
        $prevAnioUtilidadNeta = 0;
        $prevAnioAlquileresMonto = 0;

        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;

            $qYoYVentas = DB::table('ventas')->whereIn('estado', ['completada', 'devuelta']);
            $qYoYAlquileres = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $qYoYGastos = DB::table('vw_libro_caja')
                ->where('tipo', 'egreso')
                ->where(function ($sub) {
                    $sub->whereNull('clasificacion')
                        ->orWhere('clasificacion', '!=', 'retiro_personal');
                });

            $this->aplicarFiltroFecha($qYoYVentas, 'fecha_hora', $inicioYoY, $finYoY);
            $this->aplicarFiltroFecha($qYoYAlquileres, 'fecha_alquiler', $inicioYoY, $finYoY);
            $this->aplicarFiltroFecha($qYoYGastos, 'fecha', $inicioYoY, $finYoY);

            $prevAnioVentasMonto = (float) $qYoYVentas->sum('total');
            $prevAnioAlquileresMonto = (float) $qYoYAlquileres->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));
            $prevAnioGastosMonto = (float) $qYoYGastos->sum('monto');

            $prevAnioIngresosTotal = $prevAnioVentasMonto + $prevAnioAlquileresMonto;
            $prevAnioUtilidadNeta = $prevAnioIngresosTotal - $prevAnioGastosMonto;

            $varAnualIngresos = $prevAnioIngresosTotal > 0 ? round((($ingresosTotal - $prevAnioIngresosTotal) / $prevAnioIngresosTotal) * 100, 2) : null;
            $varAnualGastos = $prevAnioGastosMonto > 0 ? round((($gastosMonto - $prevAnioGastosMonto) / $prevAnioGastosMonto) * 100, 2) : null;
            $varAnualUtilidad = $prevAnioUtilidadNeta != 0 ? round((($utilidadNeta - $prevAnioUtilidadNeta) / abs($prevAnioUtilidadNeta)) * 100, 2) : null;
        }

        return [
            'ingresos_totales' => [
                'amount'              => round($ingresosTotal, 2),
                'amount_prev_year'    => round($prevAnioIngresosTotal, 2),
                'trend'               => $varIngresos,
                'variacion_anual_pct' => $varAnualIngresos,
            ],
            'gastos_totales' => [
                'amount'              => round($gastosMonto, 2),
                'amount_prev_year'    => round($prevAnioGastosMonto, 2),
                'trend'               => $varGastos,
                'variacion_anual_pct' => $varAnualGastos,
            ],
            'utilidad_neta' => [
                'amount'              => round($utilidadNeta, 2),
                'amount_prev_year'    => round($prevAnioUtilidadNeta, 2),
                'trend'               => $varUtilidad,
                'variacion_anual_pct' => $varAnualUtilidad,
            ],
            'rendimiento_alquileres' => [
                'amount'              => round($alquileresMonto, 2),
                'amount_prev_year'    => round($prevAnioAlquileresMonto, 2),
                'activeCount'         => $alquileresActivos,
            ],
        ];
    }

    private function obtenerEvolucionComercial(?Carbon $inicio, ?Carbon $fin): array
    {
        $periodos = [];
        if ($inicio && $fin) {
            $current = $inicio->copy()->startOfMonth();
            $end = $fin->copy()->startOfMonth();
        } else {
            $end = now()->startOfMonth();
            $current = now()->subMonths(11)->startOfMonth();
        }

        while ($current <= $end) {
            $periodos[] = $current->format('Y-m');
            $current->addMonth();
        }

        $startData = Carbon::parse($periodos[0] . '-01')->subYear()->startOfMonth();
        $endData = Carbon::parse($periodos[count($periodos)-1] . '-01')->endOfMonth();

        $ventasRaw = DB::table('ventas')
            ->whereIn('estado', ['completada', 'devuelta'])
            ->whereBetween('fecha_hora', [$startData, $endData])
            ->selectRaw("TO_CHAR(fecha_hora, 'YYYY-MM') as mes, SUM(total) as total")
            ->groupBy('mes')
            ->pluck('total', 'mes');

        $alquileresRaw = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado')
            ->whereBetween('fecha_alquiler', [$startData, $endData])
            ->selectRaw("TO_CHAR(fecha_alquiler, 'YYYY-MM') as mes, SUM(total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)) as total")
            ->groupBy('mes')
            ->pluck('total', 'mes');

        $rows = [];
        foreach ($periodos as $mesStr) {
            $fMes = Carbon::parse($mesStr . '-01');
            $mesAnteriorStr = $fMes->copy()->subYear()->format('Y-m');

            $ventas = (float) ($ventasRaw[$mesStr] ?? 0);
            $alquileres = (float) ($alquileresRaw[$mesStr] ?? 0);
            
            $ventasPrev = (float) ($ventasRaw[$mesAnteriorStr] ?? 0);
            $alquileresPrev = (float) ($alquileresRaw[$mesAnteriorStr] ?? 0);
            $totalPrev = $ventasPrev + $alquileresPrev;

            $rows[] = [
                'mes'                => ucfirst($fMes->locale('es')->shortMonthName . ' ' . $fMes->format('Y')),
                'ventas'             => round($ventas, 2),
                'alquileres'         => round($alquileres, 2),
                'total'              => round($ventas + $alquileres, 2),
                'total_anio_anterior'=> round($totalPrev, 2),
                'utilidad'           => 0,
            ];
        }

        return $rows;
    }

    private function obtenerTopProductos(?Carbon $inicio, ?Carbon $fin): array
    {
        // 1. Ventas por Producto
        $qVentas = DB::table('detalle_venta as dv')
            ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
            ->leftJoin('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'dv.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', DB::raw('COALESCE(vp.id_producto, pu.id_producto)'))
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where(function ($sub) {
                $sub->whereNull('dv.anulado')->orWhere('dv.anulado', false);
            })
            ->whereIn('v.estado', ['completada', 'devuelta']);

        $this->aplicarFiltroFecha($qVentas, 'v.fecha_hora', $inicio, $fin);

        $sales = $qVentas->groupBy('p.id_producto', 'p.nombre_p', 'ci.nombre')
            ->select(
                'p.id_producto',
                'p.nombre_p as name',
                'ci.nombre as category',
                DB::raw('SUM(dv.cantidad) as units'),
                DB::raw('SUM(dv.subtotal) as revenue')
            )->get();

        // 2. Alquileres por Producto
        $qAlquileres = DB::table('detalle_alquileres as da')
            ->join('alquileres as a', 'a.id_alquiler', '=', 'da.id_alquiler')
            ->leftJoin('piezas_unicas as pu', 'pu.id_pieza', '=', 'da.id_pieza')
            ->leftJoin('productos as p', 'p.id_producto', '=', 'pu.id_producto')
            ->leftJoin('categoria_inventarios as ci', 'ci.id_categoria', '=', 'p.id_categoria')
            ->where('a.estado', '!=', 'cancelado');

        $this->aplicarFiltroFecha($qAlquileres, 'a.fecha_alquiler', $inicio, $fin);

        $rentals = $qAlquileres->groupBy('p.id_producto', 'p.nombre_p', 'ci.nombre')
            ->select(
                'p.id_producto',
                'p.nombre_p as name',
                'ci.nombre as category',
                DB::raw('COUNT(da.id_detalle_a) as units'),
                DB::raw('SUM(da.precio_alquiler) as revenue')
            )->get();

        // Combinar
        $productos = [];
        foreach ($sales as $s) {
            $id = $s->id_producto;
            if (!$id) continue;
            $productos[$id] = [
                'id'       => $id,
                'name'     => $s->name,
                'category' => $s->category ?? 'Sin Categoría',
                'units'    => (int) $s->units,
                'revenue'  => (float) $s->revenue,
            ];
        }

        foreach ($rentals as $r) {
            $id = $r->id_producto;
            if (!$id) continue;
            if (!isset($productos[$id])) {
                $productos[$id] = [
                    'id'       => $id,
                    'name'     => $r->name,
                    'category' => $r->category ?? 'Sin Categoría',
                    'units'    => 0,
                    'revenue'  => 0.0,
                ];
            }
            $productos[$id]['units'] += (int) $r->units;
            $productos[$id]['revenue'] += (float) $r->revenue;
        }

        // Ordenar y tomar Top 5
        usort($productos, fn($a, $b) => $b['revenue'] <=> $a['revenue']);
        $top5 = array_slice($productos, 0, 5);

        $maxRevenue = !empty($top5) ? max(array_column($top5, 'revenue')) : 1.0;
        $totalRevenue = !empty($top5) ? array_sum(array_column($top5, 'revenue')) : 1.0;

        return array_map(function ($p, $idx) use ($maxRevenue, $totalRevenue) {
            $p['rank'] = $idx + 1;
            $p['progress'] = $maxRevenue > 0 ? round(($p['revenue'] / $maxRevenue) * 100, 1) : 0.0;
            $p['porcentaje_total'] = $totalRevenue > 0 ? round(($p['revenue'] / $totalRevenue) * 100, 1) : 0.0;
            return $p;
        }, $top5, array_keys($top5));
    }

    private function obtenerDesempenoVendedores(?Carbon $inicio, ?Carbon $fin): array
    {
        $q = DB::table('ventas as v')
            ->join('usuarios as u', 'v.id_usuario', '=', 'u.id_usuario')
            ->whereIn('v.estado', ['completada', 'devuelta']);

        $this->aplicarFiltroFecha($q, 'v.fecha_hora', $inicio, $fin);

        $rows = $q->groupBy('u.id_usuario', 'u.nombre', 'u.apellidos', 'u.cargo')
            ->select(
                'u.id_usuario as id',
                DB::raw("TRIM(CONCAT(u.nombre, ' ', COALESCE(u.apellidos, ''))) as name"),
                DB::raw("COALESCE(NULLIF(u.cargo, ''), 'Vendedor/a') as role"),
                DB::raw('SUM(v.total) as revenue'),
                DB::raw('COUNT(v.id_venta) as salesCount')
            )->get();

        $totalRevenue = (float) $rows->sum('revenue');

        return $rows->map(function ($item) use ($totalRevenue) {
            $rev = (float) $item->revenue;
            $pct = $totalRevenue > 0 ? round(($rev / $totalRevenue) * 100, 1) : 0.0;

            return [
                'id'         => $item->id,
                'name'       => $item->name ?: 'Usuario',
                'role'       => $item->role,
                'revenue'    => round($rev, 2),
                'salesCount' => (int) ($item->salescount ?? $item->salesCount ?? 0),
                'percentage' => $pct,
            ];
        })->all();
    }
}
