<?php

namespace App\Services;

use App\Models\Alquiler;
use App\Models\Auditoria;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\DetalleVenta;
use App\Models\DetalleAlquiler;
use App\Models\MovimientoFinanciero;
use App\Models\Producto;
use App\Models\Usuario;
use App\Models\Venta;
use App\Models\CategoriaInventario;
use App\Models\MetodoPago;
use App\Enums\EstadoVenta;
use App\Enums\EstadoAlquiler;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

class ReporteService
{
    // --- Helper Methods ---

    private function applyDateFilter($query, string $column, array $filtros)
    {
        $fechaDesde = !empty($filtros['fecha_desde']) ? trim($filtros['fecha_desde']) : null;
        $fechaHasta = !empty($filtros['fecha_hasta']) ? trim($filtros['fecha_hasta']) : null;

        if (!$fechaDesde && !$fechaHasta && !empty($filtros['periodo'])) {
            switch ($filtros['periodo']) {
                case 'hoy':
                    $fechaDesde = Carbon::today()->toDateString();
                    $fechaHasta = Carbon::today()->toDateString();
                    break;
                case 'esta_semana':
                    $fechaDesde = Carbon::now()->startOfWeek()->toDateString();
                    $fechaHasta = Carbon::now()->endOfWeek()->toDateString();
                    break;
                case 'este_mes':
                    $fechaDesde = Carbon::now()->startOfMonth()->toDateString();
                    $fechaHasta = Carbon::now()->endOfMonth()->toDateString();
                    break;
                case 'este_anio':
                    $fechaDesde = Carbon::now()->startOfYear()->toDateString();
                    $fechaHasta = Carbon::now()->endOfYear()->toDateString();
                    break;
                case 'todo':
                    return $query;
            }
        }

        if (!empty($fechaDesde)) {
            $query->where($column, '>=', $fechaDesde . ' 00:00:00');
        }
        if (!empty($fechaHasta)) {
            $query->where($column, '<=', $fechaHasta . ' 23:59:59');
        }
        return $query;
    }

    private function applyUserFilter($query, string $column, array $filtros)
    {
        if (!empty($filtros['id_usuario'])) {
            $query->where($column, (int)$filtros['id_usuario']);
        }
        return $query;
    }

    private function applyPaymentMethodFilter($query, string $column, array $filtros)
    {
        if (!empty($filtros['id_metodo_pago'])) {
            $query->where($column, (int)$filtros['id_metodo_pago']);
        }
        return $query;
    }

    // --- Endpoints Implementations ---

    /**
     * 1. Dashboard Ejecutivo
     */
    public function obtenerDashboardEjecutivo(array $filtros, bool $esAdmin = true): array
    {
        // KPIs
        $qVentas = Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->applyDateFilter($qVentas, 'fecha_hora', $filtros);
        $this->applyUserFilter($qVentas, 'id_usuario', $filtros);
        $this->applyPaymentMethodFilter($qVentas, 'id_metodo_pago', $filtros);
        $totalVentas = (float)$qVentas->sum('total');
        $transaccionesVentas = $qVentas->count();

        $qAlquileres = Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value);
        $this->applyDateFilter($qAlquileres, 'fecha_alquiler', $filtros);
        $this->applyUserFilter($qAlquileres, 'id_usuario', $filtros);
        if (!empty($filtros['id_metodo_pago'])) {
            $qAlquileres->where('id_metodo_p', (int)$filtros['id_metodo_pago']);
        }
        $totalAlquileres = (float)$qAlquileres->sum('total_alquiler');
        $transaccionesAlquileres = $qAlquileres->count();

        $totalIngresos = $totalVentas + $totalAlquileres;
        $totalTransacciones = $transaccionesVentas + $transaccionesAlquileres;
        $ticketPromedio = $totalTransacciones > 0 ? round($totalIngresos / $totalTransacciones, 2) : 0.00;

        $alquileresActivos = Alquiler::where('estado', EstadoAlquiler::ACTIVO->value)->count();

        // Series para Gráfico de Líneas/Áreas (Evolución de Ingresos)
        $ventasHistorico = Venta::select(
            DB::raw("DATE_TRUNC('day', fecha_hora) as dia"),
            DB::raw("SUM(total) as monto")
        )
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->applyDateFilter($ventasHistorico, 'fecha_hora', $filtros);
        $ventasSerie = $ventasHistorico->groupBy('dia')->orderBy('dia', 'asc')->get();

        $alquileresHistorico = Alquiler::select(
            DB::raw("DATE_TRUNC('day', fecha_alquiler) as dia"),
            DB::raw("SUM(total_alquiler) as monto")
        )
            ->where('estado', '!=', EstadoAlquiler::CANCELADO->value);
        $this->applyDateFilter($alquileresHistorico, 'fecha_alquiler', $filtros);
        $alquileresSerie = $alquileresHistorico->groupBy('dia')->orderBy('dia', 'asc')->get();

        // Unificar serie temporal
        $timeline = [];
        foreach ($ventasSerie as $v) {
            $date = Carbon::parse($v->dia)->toDateString();
            $timeline[$date]['fecha'] = $date;
            $timeline[$date]['ventas'] = (float)$v->monto;
            $timeline[$date]['alquileres'] = 0.00;
        }
        foreach ($alquileresSerie as $a) {
            $date = Carbon::parse($a->dia)->toDateString();
            if (!isset($timeline[$date])) {
                $timeline[$date]['fecha'] = $date;
                $timeline[$date]['ventas'] = 0.00;
            }
            $timeline[$date]['alquileres'] = (float)$a->monto;
        }
        ksort($timeline);

        // ─── Campos adicionales que espera el dashboard del frontend en la raíz ───
        // ─── Métricas y variaciones temporales ───
        $hoy = Carbon::today()->toDateString();
        $ventasHoy = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('fecha_hora', $hoy)
            ->sum('total');

        $ventasHoyCantidad = (int)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('fecha_hora', $hoy)
            ->count();

        $ventasHoyPrendas = (int)DetalleVenta::join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('ventas.fecha_hora', $hoy)
            ->where('detalle_venta.anulado', false)
            ->sum('detalle_venta.cantidad');

        // Sparkline real de ventas de hoy por hora (de 08:00 hasta hora actual o 20:00)
        $ventasPorHora = Venta::select(
            DB::raw("EXTRACT(HOUR FROM fecha_hora) as hora"),
            DB::raw("SUM(total) as monto")
        )
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('fecha_hora', $hoy)
            ->groupBy('hora')
            ->pluck('monto', 'hora')
            ->toArray();

        $currentHour = (int)Carbon::now()->hour;
        $endHour = max(20, $currentHour);
        $ventasHoySparkline = [];
        for ($h = 8; $h <= $endHour; $h++) {
            $val = (float)($ventasPorHora[(int)$h] ?? 0.0);
            $ventasHoySparkline[] = [
                'date'  => sprintf('%02d:00', $h),
                'label' => sprintf('%02d:00 hrs', $h),
                'value' => $val,
            ];
        }

        $ayer = Carbon::yesterday()->toDateString();
        $ventasAyer = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('fecha_hora', $ayer)
            ->sum('total');
        $variacionVentasHoy = $ventasAyer > 0 ? round((($ventasHoy - $ventasAyer) / $ventasAyer) * 100, 1) : null;

        $inicioMes = Carbon::now()->startOfMonth();
        $finMes = Carbon::now()->endOfMonth();
        $ingresosMesVentas = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereBetween('fecha_hora', [$inicioMes, $finMes])
            ->sum('total');
        $ingresosMesAlquileres = (float)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereBetween('fecha_alquiler', [$inicioMes, $finMes])
            ->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));
        $ingresosMes = $ingresosMesVentas + $ingresosMesAlquileres;

        // Sparkline real de ingresos acumulados/por día en el mes en curso (Día 1 hasta día actual)
        $ventasMesPorDia = Venta::select(
            DB::raw("EXTRACT(DAY FROM fecha_hora) as dia"),
            DB::raw("SUM(total) as monto")
        )
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereBetween('fecha_hora', [$inicioMes, $finMes])
            ->groupBy('dia')
            ->pluck('monto', 'dia')
            ->toArray();

        $alquileresMesPorDia = Alquiler::select(
            DB::raw("EXTRACT(DAY FROM fecha_alquiler) as dia"),
            DB::raw("SUM(total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)) as monto")
        )
            ->where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereBetween('fecha_alquiler', [$inicioMes, $finMes])
            ->groupBy('dia')
            ->pluck('monto', 'dia')
            ->toArray();

        $diaActual = (int)Carbon::now()->day;
        $ingresosMesSparkline = [];
        for ($d = 1; $d <= $diaActual; $d++) {
            $vm = (float)($ventasMesPorDia[$d] ?? 0.0);
            $am = (float)($alquileresMesPorDia[$d] ?? 0.0);
            $dateCarbon = Carbon::now()->startOfMonth()->addDays($d - 1);
            $ingresosMesSparkline[] = [
                'date'  => $dateCarbon->toDateString(),
                'label' => $dateCarbon->format('d M'),
                'value' => round($vm + $am, 2),
            ];
        }

        // Day-to-day comparable para el mes anterior
        $diasTranscurridos = (int) $inicioMes->diffInDays(Carbon::now());
        $inicioMesPasado = $inicioMes->copy()->subMonthNoOverflow()->startOfMonth();
        $finMesPasado = $inicioMesPasado->copy()->addDays($diasTranscurridos)->endOfDay();
        if ($finMesPasado->greaterThan($inicioMesPasado->copy()->endOfMonth())) {
            $finMesPasado = $inicioMesPasado->copy()->endOfMonth();
        }

        $ingresosMesPasadoVentas = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereBetween('fecha_hora', [$inicioMesPasado, $finMesPasado])
            ->sum('total');
        $ingresosMesPasadoAlquileres = (float)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereBetween('fecha_alquiler', [$inicioMesPasado, $finMesPasado])
            ->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));
        $ingresosMesPasado = $ingresosMesPasadoVentas + $ingresosMesPasadoAlquileres;
        $variacionIngresosMes = $ingresosMesPasado > 0 ? round((($ingresosMes - $ingresosMesPasado) / $ingresosMesPasado) * 100, 1) : null;

        // Alquileres activos y desglose de prendas
        $alquileresActivosContratos = (int)Alquiler::where('estado', EstadoAlquiler::ACTIVO->value)->count();
        $prendasAlquiladasActivas = (int)DetalleAlquiler::join('alquileres', 'detalle_alquileres.id_alquiler', '=', 'alquileres.id_alquiler')
            ->where('alquileres.estado', EstadoAlquiler::ACTIVO->value)
            ->count();
        if ($prendasAlquiladasActivas === 0 && $alquileresActivosContratos > 0) {
            $prendasAlquiladasActivas = (int)DetalleAlquiler::whereIn('id_alquiler', Alquiler::where('estado', EstadoAlquiler::ACTIVO->value)->pluck('id_alquiler'))->count();
        }

        // Sparkline de alquileres reales (últimos 14 días)
        $alquileresSparkline = [];
        for ($i = 13; $i >= 0; $i--) {
            $dateCarbon = Carbon::today()->subDays($i);
            $diaAlq = $dateCarbon->toDateString();
            $cnt = (int)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
                ->whereDate('fecha_alquiler', $diaAlq)
                ->count();
            $alquileresSparkline[] = [
                'date'  => $diaAlq,
                'label' => $dateCarbon->format('d/m'),
                'value' => $cnt,
            ];
        }

        $alqUltimos7 = (int)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereBetween('fecha_alquiler', [Carbon::today()->subDays(6)->startOfDay(), Carbon::today()->endOfDay()])
            ->count();
        $alqAnteriores7 = (int)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereBetween('fecha_alquiler', [Carbon::today()->subDays(13)->startOfDay(), Carbon::today()->subDays(7)->endOfDay()])
            ->count();
        $variacionAlquileres = $alqAnteriores7 > 0 ? round((($alqUltimos7 - $alqAnteriores7) / $alqAnteriores7) * 100, 1) : null;

        // Conteo robusto de bajo stock: Variantes con stock <= stock_minimo + Piezas Únicas agotadas
        $bajoStockVariantes = DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('variantes_producto.activo', true)
            ->whereColumn('variantes_producto.stock_actual', '<=', 'productos.stock_minimo')
            ->count();

        $bajoStockPiezas = DB::table('productos')
            ->where('tipo_manejo', 'pieza_unica')
            ->where('activo', true)
            ->where('stock_minimo', '>', 0)
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('piezas_unicas')
                    ->whereColumn('piezas_unicas.id_producto', 'productos.id_producto')
                    ->where('piezas_unicas.estado', 'disponible');
            })
            ->count();

        $bajoStockCount = $bajoStockVariantes + $bajoStockPiezas;

        // Sparkline real de unidades disponibles en productos con bajo stock
        $bajoStockQuery = DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('variantes_producto.activo', true)
            ->whereColumn('variantes_producto.stock_actual', '<=', 'productos.stock_minimo')
            ->select('productos.nombre_p', 'variantes_producto.stock_actual')
            ->orderBy('variantes_producto.stock_actual', 'asc')
            ->limit(10)
            ->get();

        $bajoStockSparkline = [];
        foreach ($bajoStockQuery as $item) {
            $bajoStockSparkline[] = [
                'date'  => $item->nombre_p,
                'label' => $item->nombre_p,
                'value' => (int)$item->stock_actual,
            ];
        }
        if (empty($bajoStockSparkline)) {
            $bajoStockSparkline = [
                ['date' => 'Inventario', 'label' => 'Inventario', 'value' => 0]
            ];
        }

        // ─── Gráfica Semanal (Últimos 7 días con nombres abreviados) ───
        $diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        $graficaSemanal = [];
        for ($i = 6; $i >= 0; $i--) {
            $diaCarbon = Carbon::today()->subDays($i);
            $diaStr = $diaCarbon->toDateString();
            $diaNombre = $diasSemana[$diaCarbon->dayOfWeek];

            $ventasDia = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
                ->whereDate('fecha_hora', $diaStr)
                ->sum('total');
            $alquileresDia = (float)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
                ->whereDate('fecha_alquiler', $diaStr)
                ->sum(DB::raw('total_alquiler + COALESCE(multa_retraso, 0) + COALESCE(multa_danio, 0)'));

            $graficaSemanal[] = [
                'day'     => $diaNombre,
                'fecha'   => $diaStr,
                'sales'   => $ventasDia,
                'rentals' => $alquileresDia,
            ];
        }


        // ─── Actividad Reciente (Historial unificado de Ventas y Alquileres con fotos y metadatos) ───
        $ultimasVentas = Venta::with([
            'usuario',
            'metodoPago',
            'detalles.variante.producto.fotos',
            'detalles.pieza.producto.fotos',
        ])
            ->orderBy('fecha_hora', 'desc')
            ->limit(10)
            ->get()
            ->map(function ($v) {
                $primerDetalle = $v->detalles->first();
                $primerProducto = $primerDetalle?->variante?->producto ?? $primerDetalle?->pieza?->producto;
                $fotoPrincipal = $primerProducto?->fotos?->firstWhere('es_principal', true)?->url 
                    ?? $primerProducto?->fotos?->first()?->url;
                $cantidadTotal = (int)$v->detalles->sum('cantidad');
                if ($cantidadTotal <= 0) {
                    $cantidadTotal = $v->detalles->count();
                }

                return [
                    'id'              => 'V-' . $v->id_venta,
                    'id_venta'        => $v->id_venta,
                    'tipo'            => 'venta',
                    'tipo_label'      => 'Venta',
                    'codigo'          => $v->numero_boleta ? '#' . $v->numero_boleta : '#' . str_pad($v->id_venta, 5, '0', STR_PAD_LEFT),
                    'producto_nombre' => $primerProducto?->nombre_p ?? 'Venta en Mostrador',
                    'foto_url'        => $fotoPrincipal,
                    'items_count'     => $cantidadTotal,
                    'cliente'         => [
                        'nombre' => $primerProducto ? $primerProducto->nombre_p : 'Venta en Mostrador',
                    ],
                    'encargado'       => $v->usuario?->nombre_completo ?? 'Encargado',
                    'usuario'         => $v->usuario?->nombre_completo ?? 'Encargado',
                    'metodo'          => $v->metodoPago?->nombre ?? 'Efectivo',
                    'fecha'           => $v->fecha_hora ? $v->fecha_hora->format('d/m/Y H:i') : '—',
                    'fecha_raw'       => $v->fecha_hora ? $v->fecha_hora->timestamp : 0,
                    'total'           => (float)$v->total,
                    'estado'          => $v->estado?->value ?? 'completada',
                ];
            });

        $ultimosAlquileres = Alquiler::with([
            'cliente',
            'usuario',
            'metodoPago',
            'detalles.pieza.producto.fotos',
        ])
            ->orderBy('fecha_alquiler', 'desc')
            ->limit(10)
            ->get()
            ->map(function ($a) {
                $primerDetalle = $a->detalles->first();
                $primerProducto = $primerDetalle?->pieza?->producto;
                $fotoPrincipal = $primerProducto?->fotos?->firstWhere('es_principal', true)?->url 
                    ?? $primerProducto?->fotos?->first()?->url;
                $cantidadTotal = $a->detalles->count();

                return [
                    'id'              => 'A-' . $a->id_alquiler,
                    'id_alquiler'     => $a->id_alquiler,
                    'tipo'            => 'alquiler',
                    'tipo_label'      => 'Alquiler',
                    'codigo'          => '#' . str_pad($a->id_alquiler, 5, '0', STR_PAD_LEFT),
                    'producto_nombre' => $primerProducto?->nombre_p ?? 'Prenda en Alquiler',
                    'foto_url'        => $fotoPrincipal,
                    'items_count'     => $cantidadTotal,
                    'cliente'         => [
                        'nombre' => $a->cliente ? trim($a->cliente->nombre . ' ' . ($a->cliente->apellido ?? '')) : 'Cliente General',
                    ],
                    'encargado'       => $a->usuario?->nombre_completo ?? 'Encargado',
                    'usuario'         => $a->usuario?->nombre_completo ?? 'Encargado',
                    'metodo'          => $a->metodoPago?->nombre ?? 'Efectivo',
                    'fecha'           => $a->fecha_alquiler ? $a->fecha_alquiler->format('d/m/Y H:i') : '—',
                    'fecha_raw'       => $a->fecha_alquiler ? $a->fecha_alquiler->timestamp : 0,
                    'total'           => (float)$a->total_alquiler,
                    'estado'          => $a->estado?->value ?? 'activo',
                ];
            });

        $actividadReciente = $ultimasVentas->concat($ultimosAlquileres)
            ->sortByDesc('fecha_raw')
            ->take(10)
            ->values()
            ->toArray();

        // ─── Productos Más Vendidos del Mes con Miniatura ───
        $topProductos = DetalleVenta::join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->leftJoin('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
            ->leftJoin('piezas_unicas', 'detalle_venta.id_pieza', '=', 'piezas_unicas.id_pieza')
            ->leftJoin('productos as pv', 'variantes_producto.id_producto', '=', 'pv.id_producto')
            ->leftJoin('productos as pp', 'piezas_unicas.id_producto', '=', 'pp.id_producto')
            ->leftJoin('categoria_inventarios as cv', 'pv.id_categoria', '=', 'cv.id_categoria')
            ->leftJoin('categoria_inventarios as cp', 'pp.id_categoria', '=', 'cp.id_categoria')
            ->leftJoin('fotos_producto as fpv', function ($j) {
                $j->on('pv.id_producto', '=', 'fpv.id_producto')->where('fpv.es_principal', true);
            })
            ->leftJoin('fotos_producto as fpp', function ($j) {
                $j->on('pp.id_producto', '=', 'fpp.id_producto')->where('fpp.es_principal', true);
            })
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false)
            ->whereBetween('ventas.fecha_hora', [$inicioMes, $finMes])
            ->select(
                DB::raw("COALESCE(pv.id_producto, pp.id_producto) as id_producto"),
                DB::raw("COALESCE(pv.nombre_p, pp.nombre_p) as nombre"),
                DB::raw("COALESCE(pv.tipo_manejo, pp.tipo_manejo) as tipo_manejo"),
                DB::raw("COALESCE(cv.nombre, cp.nombre, 'General') as categoria"),
                DB::raw("COALESCE(fpv.url, fpp.url) as thumbnail_url"),
                DB::raw("SUM(detalle_venta.cantidad) as unidades_vendidas"),
                DB::raw("SUM(detalle_venta.subtotal) as ingresos")
            )
            ->groupBy(
                DB::raw("COALESCE(pv.id_producto, pp.id_producto)"),
                DB::raw("COALESCE(pv.nombre_p, pp.nombre_p)"),
                DB::raw("COALESCE(pv.tipo_manejo, pp.tipo_manejo)"),
                DB::raw("COALESCE(cv.nombre, cp.nombre, 'General')"),
                DB::raw("COALESCE(fpv.url, fpp.url)")
            )
            ->orderByDesc('unidades_vendidas')
            ->limit(5)
            ->get();

        return [
            'ventas_hoy'                  => 'Bs ' . number_format($ventasHoy, 2, '.', ''),
            'ventas_hoy_monto'            => $ventasHoy,
            'ventas_hoy_cantidad'         => $ventasHoyCantidad,
            'ventas_hoy_prendas'          => $ventasHoyPrendas,
            'ventas_hoy_sparkline'        => $ventasHoySparkline,

            'ingresos_mes'                => $esAdmin ? ('Bs ' . number_format($ingresosMes, 2, '.', '')) : null,
            'ingresos_mes_monto'          => $esAdmin ? $ingresosMes : 0.0,
            'ingresos_mes_sparkline'      => $esAdmin ? $ingresosMesSparkline : [],
            'variacion_ventas_hoy'        => $variacionVentasHoy,
            'variacion_ingresos_mes'      => $esAdmin ? $variacionIngresosMes : null,

            'alquileres_activos'          => ($prendasAlquiladasActivas > 0 ? $prendasAlquiladasActivas : $alquileresActivosContratos) . (($prendasAlquiladasActivas === 1 || ($prendasAlquiladasActivas === 0 && $alquileresActivosContratos === 1)) ? ' prenda' : ' prendas'),
            'alquileres_activos_cantidad' => $alquileresActivosContratos,
            'prendas_alquiladas_activas'  => $prendasAlquiladasActivas,
            'alquileres_sparkline'        => $alquileresSparkline,
            'variacion_alquileres'        => $variacionAlquileres,

            'bajo_stock'                  => $bajoStockCount . ' artículos',
            'bajo_stock_count'            => $bajoStockCount,
            'bajo_stock_variantes_count'  => $bajoStockVariantes,
            'bajo_stock_piezas_count'     => $bajoStockPiezas,
            'bajo_stock_sparkline'        => $bajoStockSparkline,

            'grafica_semanal'             => $esAdmin ? $graficaSemanal : [],
            'actividad_reciente'          => $actividadReciente,
            'productos_mas_vendidos'      => $esAdmin ? $topProductos : [],
            'kpis' => [
                'total_ingresos'           => $esAdmin ? $totalIngresos : 0.0,
                'ingresos_ventas'          => $esAdmin ? $totalVentas : 0.0,
                'ingresos_alquileres'      => $esAdmin ? $totalAlquileres : 0.0,
                'ticket_promedio'          => $esAdmin ? $ticketPromedio : 0.0,
                'alquileres_activos'       => $alquileresActivos,
                'cantidad_transacciones'   => $totalTransacciones,
            ],
            'grafico_ingresos'            => $esAdmin ? array_values($timeline) : [],
        ];
    }

    /**
     * 2. Resumen General
     */
    public function obtenerResumenGeneral(array $filtros): array
    {
        $totalClientes = Cliente::count();

        // Productos bajo stock mínimo
        $productosBajoStock = Producto::whereHas('variantes', function ($q) {
            $q->whereRaw('stock_actual <= stock_minimo');
        })->count();

        $hoy = Carbon::today()->toDateString();

        $ventasHoy = (float)Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->whereDate('fecha_hora', $hoy)
            ->sum('total');

        $alquileresHoy = (float)Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value)
            ->whereDate('fecha_alquiler', $hoy)
            ->sum('total_alquiler');

        return [
            'total_clientes'       => $totalClientes,
            'productos_bajo_stock' => $productosBajoStock,
            'ventas_hoy'           => $ventasHoy,
            'alquileres_hoy'       => $alquileresHoy,
        ];
    }

    /**
     * 3. Reporte de Ventas
     */
    public function obtenerReporteVentas(array $filtros): LengthAwarePaginator
    {
        $query = Venta::with(['usuario', 'metodoPago', 'caja']);

        if (!empty($filtros['estado'])) {
            $query->where('estado', $filtros['estado']);
        } else {
            $query->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        }

        $this->applyDateFilter($query, 'fecha_hora', $filtros);
        $this->applyUserFilter($query, 'id_usuario', $filtros);
        $this->applyPaymentMethodFilter($query, 'id_metodo_pago', $filtros);

        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $query->where('numero_boleta', 'ILIKE', "%{$term}%");
        }

        $perPage = max(1, min((int)($filtros['per_page'] ?? 25), 100));

        return $query->orderBy('fecha_hora', 'desc')->paginate($perPage);
    }

    /**
     * 4. Reporte por Categorías
     */
    public function obtenerReporteCategorias(array $filtros): array
    {
        // 1. Ingresos por ventas de categorías
        $qVentas = DetalleVenta::join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->join('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->select(
                'categoria_inventarios.nombre as categoria',
                DB::raw('SUM(detalle_venta.cantidad) as cantidad_vendida'),
                DB::raw('SUM(detalle_venta.subtotal) as total_ventas')
            )
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false);

        $this->applyDateFilter($qVentas, 'ventas.fecha_hora', $filtros);
        if (!empty($filtros['id_categoria'])) {
            $qVentas->where('categoria_inventarios.id_categoria', (int)$filtros['id_categoria']);
        }
        $ventasCat = $qVentas->groupBy('categoria_inventarios.nombre')->get();

        // 2. Ingresos por alquileres de categorías
        $qAlquileres = DetalleAlquiler::join('alquileres', 'detalle_alquileres.id_alquiler', '=', 'alquileres.id_alquiler')
            ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->select(
                'categoria_inventarios.nombre as categoria',
                DB::raw('COUNT(detalle_alquileres.id_detalle_a) as cantidad_alquilada'),
                DB::raw('SUM(detalle_alquileres.precio_alquiler) as total_alquileres')
            )
            ->where('alquileres.estado', '!=', EstadoAlquiler::CANCELADO->value);

        $this->applyDateFilter($qAlquileres, 'alquileres.fecha_alquiler', $filtros);
        if (!empty($filtros['id_categoria'])) {
            $qAlquileres->where('categoria_inventarios.id_categoria', (int)$filtros['id_categoria']);
        }
        $alquileresCat = $qAlquileres->groupBy('categoria_inventarios.nombre')->get();

        // Unificar resultados
        $resumen = [];
        foreach ($ventasCat as $vc) {
            $cat = $vc->categoria;
            $resumen[$cat]['categoria'] = $cat;
            $resumen[$cat]['cantidad_vendida'] = (int)$vc->cantidad_vendida;
            $resumen[$cat]['total_ventas'] = (float)$vc->total_ventas;
            $resumen[$cat]['cantidad_alquilada'] = 0;
            $resumen[$cat]['total_alquileres'] = 0.00;
            $resumen[$cat]['total_acumulado'] = (float)$vc->total_ventas;
        }
        foreach ($alquileresCat as $ac) {
            $cat = $ac->categoria;
            if (!isset($resumen[$cat])) {
                $resumen[$cat]['categoria'] = $cat;
                $resumen[$cat]['cantidad_vendida'] = 0;
                $resumen[$cat]['total_ventas'] = 0.00;
            }
            $resumen[$cat]['cantidad_alquilada'] = (int)$ac->cantidad_alquilada;
            $resumen[$cat]['total_alquileres'] = (float)$ac->total_alquileres;
            $resumen[$cat]['total_acumulado'] = $resumen[$cat]['total_ventas'] + (float)$ac->total_alquileres;
        }

        return array_values($resumen);
    }

    /**
     * 5. Reporte de Productos
     */
    public function obtenerReporteProductos(array $filtros): array
    {
        $qVentas = DetalleVenta::join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->join('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->select(
                'productos.id_producto',
                'productos.nombre_p as nombre',
                DB::raw('SUM(detalle_venta.cantidad) as cantidad_vendida'),
                DB::raw('SUM(detalle_venta.subtotal) as total_ventas')
            )
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false);

        $this->applyDateFilter($qVentas, 'ventas.fecha_hora', $filtros);
        if (!empty($filtros['id_producto'])) {
            $qVentas->where('productos.id_producto', (int)$filtros['id_producto']);
        }
        $ventasProd = $qVentas->groupBy('productos.id_producto', 'productos.nombre_p')->get();

        $qAlquileres = DetalleAlquiler::join('alquileres', 'detalle_alquileres.id_alquiler', '=', 'alquileres.id_alquiler')
            ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->select(
                'productos.id_producto',
                'productos.nombre_p as nombre',
                DB::raw('COUNT(detalle_alquileres.id_detalle_a) as cantidad_alquilada'),
                DB::raw('SUM(detalle_alquileres.precio_alquiler) as total_alquileres')
            )
            ->where('alquileres.estado', '!=', EstadoAlquiler::CANCELADO->value);

        $this->applyDateFilter($qAlquileres, 'alquileres.fecha_alquiler', $filtros);
        if (!empty($filtros['id_producto'])) {
            $qAlquileres->where('productos.id_producto', (int)$filtros['id_producto']);
        }
        $alquileresProd = $qAlquileres->groupBy('productos.id_producto', 'productos.nombre_p')->get();

        // Consolidador
        $productos = [];
        foreach ($ventasProd as $vp) {
            $id = $vp->id_producto;
            $productos[$id]['id'] = $id;
            $productos[$id]['nombre'] = $vp->nombre;
            $productos[$id]['unidades_vendidas'] = (int)$vp->cantidad_vendida;
            $productos[$id]['total_ventas'] = (float)$vp->total_ventas;
            $productos[$id]['unidades_alquiladas'] = 0;
            $productos[$id]['total_alquileres'] = 0.00;
            $productos[$id]['total_ingresos'] = (float)$vp->total_ventas;
        }
        foreach ($alquileresProd as $ap) {
            $id = $ap->id_producto;
            if (!isset($productos[$id])) {
                $productos[$id]['id'] = $id;
                $productos[$id]['nombre'] = $ap->nombre;
                $productos[$id]['unidades_vendidas'] = 0;
                $productos[$id]['total_ventas'] = 0.00;
            }
            $productos[$id]['unidades_alquiladas'] = (int)$ap->cantidad_alquilada;
            $productos[$id]['total_alquileres'] = (float)$ap->total_alquileres;
            $productos[$id]['total_ingresos'] = $productos[$id]['total_ventas'] + (float)$ap->total_alquileres;
        }

        // Ordenar por ingresos totales descendente
        usort($productos, fn($a, $b) => $b['total_ingresos'] <=> $a['total_ingresos']);

        return $productos;
    }

    /**
     * 6. Reporte de Inventario
     */
    public function obtenerReporteInventario(array $filtros): array
    {
        // Valoración de variantes (productos stock)
        $variantes = DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->leftJoin('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->leftJoin('tallas', 'variantes_producto.id_talla', '=', 'tallas.id_talla')
            ->leftJoin('colores', 'variantes_producto.id_color', '=', 'colores.id_color')
            ->select(
                'productos.nombre_p as producto',
                'categoria_inventarios.nombre as categoria',
                'tallas.valor as talla',
                'colores.nombre as color',
                'variantes_producto.stock_actual',
                DB::raw('COALESCE(variantes_producto.precio_compra, productos.precio_compra, 0.00) as costo'),
                DB::raw('COALESCE(variantes_producto.precio_venta, productos.precio_venta_base, 0.00) as precio')
            );
        if (!empty($filtros['id_categoria'])) {
            $variantes->where('categoria_inventarios.id_categoria', (int)$filtros['id_categoria']);
        }
        $variantesData = $variantes->get();

        $inventarioStock = [];
        $valoracionCostoTotalCents = 0;
        $valoracionVentaTotalCents = 0;

        foreach ($variantesData as $v) {
            $costoUnitCents = (int) round((float)$v->costo * 100);
            $precioUnitCents = (int) round((float)$v->precio * 100);
            $stock = (int)$v->stock_actual;
            $costoTotalCents = $stock * $costoUnitCents;
            $ventaTotalCents = $stock * $precioUnitCents;

            $valoracionCostoTotalCents += $costoTotalCents;
            $valoracionVentaTotalCents += $ventaTotalCents;

            $inventarioStock[] = [
                'producto'         => $v->producto,
                'categoria'        => $v->categoria,
                'talla'            => $v->talla,
                'color'            => $v->color,
                'tipo'             => 'Stock',
                'stock_actual'     => $stock,
                'costo_unitario'   => $costoUnitCents / 100,
                'precio_unidad'    => $precioUnitCents / 100,
                'valoracion_costo' => $costoTotalCents / 100,
                'valoracion_venta' => $ventaTotalCents / 100,
            ];
        }

        // Valoración de Piezas Únicas
        $piezas = DB::table('piezas_unicas')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->leftJoin('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->leftJoin('tallas', 'piezas_unicas.id_talla', '=', 'tallas.id_talla')
            ->leftJoin('colores', 'piezas_unicas.id_color', '=', 'colores.id_color')
            ->select(
                'productos.nombre_p as producto',
                'categoria_inventarios.nombre as categoria',
                'tallas.valor as talla',
                'colores.nombre as color',
                'piezas_unicas.estado',
                DB::raw('COALESCE(piezas_unicas.precio_venta, productos.precio_venta_base, 0.00) as precio'),
                DB::raw('COALESCE(piezas_unicas.precio_compra, productos.precio_compra, 0.00) as costo')
            );
        if (!empty($filtros['id_categoria'])) {
            $piezas->where('categoria_inventarios.id_categoria', (int)$filtros['id_categoria']);
        }
        $piezasData = $piezas->get();

        foreach ($piezasData as $p) {
            // Cada pieza única representa 1 unidad física disponible, mantenimiento, alquilada, vendida, etc.
            // Si está vendida, ya no forma parte del inventario físico activo.
            if ($p->estado === 'vendida') {
                continue;
            }

            $costoUnitCents = (int) round((float)$p->costo * 100);
            $precioUnitCents = (int) round((float)$p->precio * 100);

            $valoracionCostoTotalCents += $costoUnitCents;
            $valoracionVentaTotalCents += $precioUnitCents;

            $inventarioStock[] = [
                'producto'         => $p->producto,
                'categoria'        => $p->categoria,
                'talla'            => $p->talla,
                'color'            => $p->color,
                'tipo'             => 'Pieza Única (' . $p->estado . ')',
                'stock_actual'     => 1,
                'costo_unitario'   => $costoUnitCents / 100,
                'precio_unidad'    => $precioUnitCents / 100,
                'valoracion_costo' => $costoUnitCents / 100,
                'valoracion_venta' => $precioUnitCents / 100,
            ];
        }

        return [
            'resumen' => [
                'valoracion_costo' => $valoracionCostoTotalCents / 100,
                'valoracion_venta' => $valoracionVentaTotalCents / 100,
                'items_totales'    => count($inventarioStock),
            ],
            'inventario' => $inventarioStock,
        ];
    }

    /**
     * 7. Reporte de Clientes (Frecuencia e Ingresos - Basado en Alquileres)
     */
    public function obtenerReporteClientes(array $filtros): array
    {
        $query = Alquiler::join('clientes', 'alquileres.id_cliente', '=', 'clientes.id_cliente')
            ->select(
                'clientes.id_cliente',
                'clientes.nombre',
                'clientes.telefono',
                DB::raw('COUNT(alquileres.id_alquiler) as total_alquileres'),
                DB::raw('SUM(alquileres.total_alquiler) as total_gastado')
            )
            ->where('alquileres.estado', '!=', EstadoAlquiler::CANCELADO->value);

        $this->applyDateFilter($query, 'alquileres.fecha_alquiler', $filtros);

        if (!empty($filtros['id_cliente'])) {
            $query->where('clientes.id_cliente', (int)$filtros['id_cliente']);
        }
        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $query->where('clientes.nombre', 'ILIKE', "%{$term}%");
        }

        $ranking = $query->groupBy('clientes.id_cliente', 'clientes.nombre', 'clientes.telefono')
            ->orderBy('total_gastado', 'desc')
            ->get()
            ->map(fn($item) => [
                'id'         => $item->id_cliente,
                'nombre'     => $item->nombre,
                'telefono'   => $item->telefono,
                'alquileres' => (int)$item->total_alquileres,
                'gastado'    => (float)$item->total_gastado,
            ]);

        return $ranking->toArray();
    }

    /**
     * 8. Reporte de Alquileres
     */
    public function obtenerReporteAlquileres(array $filtros): array
    {
        $query = Alquiler::with(['cliente', 'usuario', 'metodoPago']);

        $this->applyDateFilter($query, 'fecha_alquiler', $filtros);
        $this->applyUserFilter($query, 'id_usuario', $filtros);

        if (!empty($filtros['id_cliente'])) {
            $query->where('id_cliente', (int)$filtros['id_cliente']);
        }

        $alquileres = $query->orderBy('fecha_alquiler', 'desc')->get();

        $totalAlquileres = $alquileres->count();
        $totalMultasRetraso = (float)$alquileres->sum('multa_retraso');
        $totalMultasDanio = (float)$alquileres->sum('multa_danio');

        $activos = $alquileres->where('estado', EstadoAlquiler::ACTIVO)->count();
        $devueltos = $alquileres->where('estado', EstadoAlquiler::DEVUELTO)->count();
        $retrasados = $alquileres->where('estado', EstadoAlquiler::ATRASADO)->count();

        $alquileresList = $alquileres->map(fn($item) => [
            'id'              => $item->id_alquiler,
            'cliente'         => $item->cliente?->nombre ?? 'N/A',
            'vendedor'        => $item->usuario?->nombre_completo ?? 'N/A',
            'fecha_alquiler'  => $item->fecha_alquiler?->toDateString(),
            'fecha_entrega'   => $item->fecha_devolucion_estimada?->toDateString(),
            'fecha_devolucion'=> $item->fecha_devolucion_real?->toDateString(),
            'estado'          => $item->estado?->value,
            'monto'           => (float)$item->total_alquiler,
            'multa_retraso'   => (float)$item->multa_retraso,
            'multa_danio'     => (float)$item->multa_danio,
        ]);

        return [
            'resumen' => [
                'total_alquileres' => $totalAlquileres,
                'activos'          => $activos,
                'devueltos'        => $devueltos,
                'retrasados'       => $retrasados,
                'total_multas'     => $totalMultasRetraso + $totalMultasDanio,
                'multa_retraso'    => $totalMultasRetraso,
                'multa_danio'      => $totalMultasDanio,
            ],
            'alquileres' => $alquileresList->toArray(),
        ];
    }

    /**
     * 9. Reporte Financiero (Ingresos vs Egresos)
     */
    public function obtenerReporteFinanciero(array $filtros): array
    {
        // 1. Ingresos
        // Ventas
        $qVentas = Venta::whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->applyDateFilter($qVentas, 'fecha_hora', $filtros);
        $ventasIngreso = (float)$qVentas->sum('total');

        // Alquileres
        $qAlquileres = Alquiler::where('estado', '!=', EstadoAlquiler::CANCELADO->value);
        $this->applyDateFilter($qAlquileres, 'fecha_alquiler', $filtros);
        $alquileresIngreso = (float)$qAlquileres->sum('total_alquiler');

        // Otros ingresos registrados manualmente en caja
        $qManualesIngreso = MovimientoFinanciero::whereHas('categoria', function($q) {
            $q->where('tipo', 'ingreso');
        })
            ->whereNull('id_venta')
            ->whereNull('id_alquiler');
        $this->applyDateFilter($qManualesIngreso, 'fecha', $filtros);
        $otrosIngresos = (float)$qManualesIngreso->sum('monto');

        // 2. Egresos
        // Compras de stock
        $qCompras = DB::table('compras')
            ->select(DB::raw('SUM(monto_total) as total'))
            ->where('estado', '!=', 'anulada');
        if (!empty($filtros['fecha_desde'])) {
            $qCompras->where('fecha_compra', '>=', trim($filtros['fecha_desde']) . ' 00:00:00');
        }
        if (!empty($filtros['fecha_hasta'])) {
            $qCompras->where('fecha_compra', '<=', trim($filtros['fecha_hasta']) . ' 23:59:59');
        }
        $comprasEgreso = (float)$qCompras->first()?->total;

        // Gastos operativos registrados manualmente en caja (excluyendo anulados)
        $qManualesEgreso = MovimientoFinanciero::where('anulado', false)
            ->whereHas('categoria', function($q) {
                $q->where('tipo', 'egreso');
            });
        $this->applyDateFilter($qManualesEgreso, 'fecha', $filtros);
        $otrosEgresos = (float)$qManualesEgreso->sum('monto');

        $totalIngresos = $ventasIngreso + $alquileresIngreso + $otrosIngresos;
        $totalEgresos = $comprasEgreso + $otrosEgresos;
        $balance = $totalIngresos - $totalEgresos;

        return [
            'ingresos' => [
                'ventas'         => $ventasIngreso,
                'alquileres'     => $alquileresIngreso,
                'otros_ingresos' => $otrosIngresos,
                'total'          => $totalIngresos,
            ],
            'egresos' => [
                'compras_stock'  => $comprasEgreso,
                'gastos_caja'    => $otrosEgresos,
                'total'          => $totalEgresos,
            ],
            'utilidad_neta' => $balance,
        ];
    }

    /**
     * 10. Reporte de Caja
     */
    public function obtenerReporteCaja(array $filtros): array
    {
        $query = Caja::with(['usuarioApertura', 'usuarioCierre']);

        if (!empty($filtros['fecha_desde'])) {
            $query->where('fecha_apertura', '>=', trim($filtros['fecha_desde']) . ' 00:00:00');
        }
        if (!empty($filtros['fecha_hasta'])) {
            $query->where('fecha_apertura', '<=', trim($filtros['fecha_hasta']) . ' 23:59:59');
        }

        $cajas = $query->orderBy('fecha_apertura', 'desc')->get();

        $cajasList = $cajas->map(fn($item) => [
            'id'               => $item->id_caja,
            'fecha_apertura'   => $item->fecha_apertura?->toIso8601String(),
            'fecha_cierre'     => $item->fecha_cierre?->toIso8601String(),
            'monto_apertura'   => (float)$item->monto_apertura,
            'monto_cierre'     => (float)$item->monto_cierre,
            'usuario_apertura' => $item->usuarioApertura?->nombre_completo ?? 'N/A',
            'usuario_cierre'   => $item->usuarioCierre?->nombre_completo ?? 'N/A',
            'estado'           => $item->estado?->value,
            'observaciones'    => $item->observaciones,
        ]);

        return $cajasList->toArray();
    }

    /**
     * 11. Reporte por Usuarios
     */
    public function obtenerReporteUsuarios(array $filtros): array
    {
        $usuarios = Usuario::all();
        $reporte = [];

        foreach ($usuarios as $u) {
            // Ventas
            $qVentas = Venta::where('id_usuario', $u->id_usuario)
                ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->applyDateFilter($qVentas, 'fecha_hora', $filtros);
            $ventasMonto = (float)$qVentas->sum('total');
            $ventasCount = $qVentas->count();

            // Alquileres
            $qAlquileres = Alquiler::where('id_usuario', $u->id_usuario)
                ->where('estado', '!=', EstadoAlquiler::CANCELADO->value);
            $this->applyDateFilter($qAlquileres, 'fecha_alquiler', $filtros);
            $alquileresMonto = (float)$qAlquileres->sum('total_alquiler');
            $alquileresCount = $qAlquileres->count();

            $reporte[] = [
                'usuario_id'     => $u->id_usuario,
                'nombre'         => $u->nombre_completo,
                'ventas_count'   => $ventasCount,
                'ventas_total'   => $ventasMonto,
                'alquileres_count' => $alquileresCount,
                'alquileres_total' => $alquileresMonto,
                'total_generado' => $ventasMonto + $alquileresMonto,
            ];
        }

        usort($reporte, fn($a, $b) => $b['total_generado'] <=> $a['total_generado']);

        return $reporte;
    }



    /**
     * 13. Reporte de Rentabilidad (Margen Bruto)
     */
    public function obtenerReporteRentabilidad(array $filtros): array
    {
        // Nota: COGS (costo de venta) se calcula estimando con la columna productos.precio_compra.
        // Dado que detalle_venta no posee costo histórico, se realiza un join dinámico a productos.
        $ventasRentables = DetalleVenta::join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->join('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->select(
                'productos.id_producto',
                'productos.nombre_p as producto',
                DB::raw('SUM(detalle_venta.cantidad) as unidades_vendidas'),
                DB::raw('SUM(detalle_venta.subtotal) as ingresos_totales'),
                DB::raw('SUM(detalle_venta.cantidad * COALESCE(detalle_venta.costo_unitario, productos.precio_compra, 0.00)) as costo_total')
            )
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false);

        $this->applyDateFilter($ventasRentables, 'ventas.fecha_hora', $filtros);
        $ventasData = $ventasRentables->groupBy('productos.id_producto', 'productos.nombre_p')->get();

        $rentabilidad = [];
        foreach ($ventasData as $v) {
            $ingresos = (float)$v->ingresos_totales;
            $costo = (float)$v->costo_total;
            $utilidad = $ingresos - $costo;
            $margen = $ingresos > 0 ? round(($utilidad / $ingresos) * 100, 2) : 0.00;

            $rentabilidad[] = [
                'producto_id'       => $v->id_producto,
                'producto'          => $v->producto,
                'unidades_vendidas' => (int)$v->unidades_vendidas,
                'ingresos'          => $ingresos,
                'costo'             => $costo,
                'utilidad_bruta'    => $utilidad,
                'margen_porcentaje' => $margen,
            ];
        }

        usort($rentabilidad, fn($a, $b) => $b['utilidad_bruta'] <=> $a['utilidad_bruta']);

        return $rentabilidad;
    }

    /**
     * 14. Reporte de Tendencias y Horas Pico
     */
    public function obtenerReporteTendencias(array $filtros): array
    {
        // 1. Ventas por hora del día
        $ventasPorHora = Venta::select(
            DB::raw("EXTRACT(HOUR FROM fecha_hora) as hora"),
            DB::raw("COUNT(id_venta) as transacciones"),
            DB::raw("SUM(total) as monto")
        )
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->applyDateFilter($ventasPorHora, 'fecha_hora', $filtros);
        $horas = $ventasPorHora->groupBy(DB::raw("EXTRACT(HOUR FROM fecha_hora)"))
            ->orderBy('hora', 'asc')
            ->get()
            ->map(fn($item) => [
                'hora'          => (int)$item->hora . ':00',
                'transacciones' => (int)$item->transacciones,
                'monto'         => (float)$item->monto,
            ]);

        // 2. Ventas por día de la semana
        $ventasPorDiaSemana = Venta::select(
            DB::raw("EXTRACT(DOW FROM fecha_hora) as dia_semana"),
            DB::raw("COUNT(id_venta) as transacciones"),
            DB::raw("SUM(total) as monto")
        )
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->applyDateFilter($ventasPorDiaSemana, 'fecha_hora', $filtros);
        $diasMapping = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        $dias = $ventasPorDiaSemana->groupBy(DB::raw("EXTRACT(DOW FROM fecha_hora)"))
            ->orderBy('dia_semana', 'asc')
            ->get()
            ->map(fn($item) => [
                'dia'           => $diasMapping[(int)$item->dia_semana] ?? 'Desconocido',
                'transacciones' => (int)$item->transacciones,
                'monto'         => (float)$item->monto,
            ]);

        return [
            'horas_pico'     => $horas->toArray(),
            'dias_semanales' => $dias->toArray(),
        ];
    }

    /**
     * 15. Reporte de Auditoría
     */
    public function obtenerReporteAuditoria(array $filtros): array
    {
        $query = Auditoria::select(
            'tabla_afectada',
            'accion',
            DB::raw('COUNT(id_auditoria) as cantidad')
        );

        if (!empty($filtros['fecha_desde'])) {
            $query->where('fecha', '>=', trim($filtros['fecha_desde']) . ' 00:00:00');
        }
        if (!empty($filtros['fecha_hasta'])) {
            $query->where('fecha', '<=', trim($filtros['fecha_hasta']) . ' 23:59:59');
        }

        $resumen = $query->groupBy('tabla_afectada', 'accion')
            ->orderBy('cantidad', 'desc')
            ->get()
            ->map(fn($item) => [
                'tabla'    => $item->tabla_afectada,
                'accion'   => $item->accion,
                'cantidad' => (int)$item->cantidad,
            ]);

        return $resumen->toArray();
    }
}
