<?php

namespace App\Services\Reportes;

use App\Enums\EstadoVenta;
use App\Models\DetalleVenta;
use App\Models\Venta;
use App\Services\Concerns\FiltroFechaTrait;
use App\Services\Concerns\MapeaEstadoUiTrait;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ReporteVentasService
 *
 * Servicio dedicado al reporte ① de Ventas.
 * Define el patrón que se repetirá en todos los demás reportes (②–⑦).
 *
 * Método público principal: obtener(array $filtros): array
 * Devuelve exactamente la forma de JSON que VentasTab.jsx necesita.
 */
class ReporteVentasService
{
    use FiltroFechaTrait;
    use MapeaEstadoUiTrait;

    // ──────────────────────────────────────────────────────────────────────────
    // PUNTO DE ENTRADA PÚBLICO
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Genera el reporte completo de Ventas.
     *
     * @param  array  $filtros  Filtros validados por IndexReporteRequest.
     * @return array  Datos listos para serializar por ReporteVentasResource.
     */
    public function obtener(array $filtros): array
    {
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);
        $granularidad      = $this->resolverGranularidad($inicio, $fin);

        $kpis                = $this->calcularKpis($inicio, $fin, $rangoAnterior, $rangoAnioAnterior, $filtros);
        $donuts              = $this->calcularDonuts($inicio, $fin, $filtros);
        $curvaTemporal       = $this->calcularCurvaTemporal($inicio, $fin, $rangoAnioAnterior, $granularidad, $filtros);
        $rankingVendedores   = $this->calcularRankingVendedores($inicio, $fin, $filtros);
        $tabla               = $this->obtenerTabla($inicio, $fin, $filtros);

        return [
            'periodo'            => $this->describePeriodo($inicio, $fin, $filtros),
            'granularidad'       => $granularidad,
            'kpis'               => $kpis,
            'donuts'             => $donuts,
            'curva_temporal'     => $curvaTemporal,
            'ranking_vendedores' => $rankingVendedores['vendedores'],
            'total_vendedores'   => $rankingVendedores['total_vendedores'],
            'tabla'              => $tabla,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // KPIs
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularKpis(
        ?Carbon $inicio,
        ?Carbon $fin,
        ?array  $rangoAnterior,
        ?array  $rangoAnioAnterior,
        array   $filtros
    ): array {
        // ── Período actual ────────────────────────────────────────────────────
        $qActual = $this->baseQuery($filtros)
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->aplicarFiltroFecha($qActual, 'ventas.fecha_hora', $inicio, $fin);

        $statsActual = (clone $qActual)
            ->selectRaw('SUM(ventas.total) as total_monto, COUNT(ventas.id_venta) as total_count')
            ->first();

        $totalMonto = (float) ($statsActual->total_monto ?? 0);
        $totalCount = (int)   ($statsActual->total_count ?? 0);
        $ticketProm = $totalCount > 0 ? round($totalMonto / $totalCount, 2) : 0.0;

        // ── Anuladas (en el período, sin filtro de estado) ───────────────────
        $qAnuladas = Venta::query()
            ->where('estado', EstadoVenta::ANULADA->value);
        $this->aplicarFiltroFecha($qAnuladas, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $qAnuladas->where('id_usuario', (int) $filtros['id_usuario']);
        }

        $statsAnuladas = $qAnuladas
            ->selectRaw('COUNT(id_venta) as count_anuladas, SUM(total) as monto_anuladas')
            ->first();

        $countAnuladas = (int)   ($statsAnuladas->count_anuladas ?? 0);
        $montoAnuladas = (float) ($statsAnuladas->monto_anuladas ?? 0);

        $qTotalGeneral = Venta::query();
        $this->aplicarFiltroFecha($qTotalGeneral, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $qTotalGeneral->where('id_usuario', (int) $filtros['id_usuario']);
        }
        $totalGeneral = $qTotalGeneral->count();

        $pctAnuladas = $totalGeneral > 0
            ? round(($countAnuladas / $totalGeneral) * 100, 2)
            : 0.0;

        // ── Período anterior inmediato ─────────────────────────────────────────
        $variacionVentas = null;
        $variacionTicket = null;

        if ($rangoAnterior !== null) {
            [$inicioAnt, $finAnt] = $rangoAnterior;

            $qAnterior = $this->baseQuery($filtros)
                ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->aplicarFiltroFecha($qAnterior, 'ventas.fecha_hora', $inicioAnt, $finAnt);

            $statsAnt  = (clone $qAnterior)
                ->selectRaw('SUM(ventas.total) as total_monto, COUNT(ventas.id_venta) as total_count')
                ->first();

            $montoAnt  = (float) ($statsAnt->total_monto ?? 0);
            $countAnt  = (int)   ($statsAnt->total_count ?? 0);
            $ticketAnt = $countAnt > 0 ? round($montoAnt / $countAnt, 2) : 0.0;

            $variacionVentas = $this->calcularVariacion($totalMonto, $montoAnt);
            $variacionTicket = $this->calcularVariacion($ticketProm, $ticketAnt);
        }

        // ── Mismo período del AÑO ANTERIOR (YoY) ──────────────────────────────
        $variacionAnualVentas = null;
        $variacionAnualTicket = null;
        $montoYoY  = 0.0;
        $ticketYoY = 0.0;

        if ($rangoAnioAnterior !== null) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;

            $qYoY = $this->baseQuery($filtros)
                ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->aplicarFiltroFecha($qYoY, 'ventas.fecha_hora', $inicioYoY, $finYoY);

            $statsYoY  = (clone $qYoY)
                ->selectRaw('SUM(ventas.total) as total_monto, COUNT(ventas.id_venta) as total_count')
                ->first();

            $montoYoY  = (float) ($statsYoY->total_monto ?? 0);
            $countYoY  = (int)   ($statsYoY->total_count ?? 0);
            $ticketYoY = $countYoY > 0 ? round($montoYoY / $countYoY, 2) : 0.0;

            $variacionAnualVentas = $this->calcularVariacion($totalMonto, $montoYoY);
            $variacionAnualTicket = $this->calcularVariacion($ticketProm, $ticketYoY);
        }

        return [
            'total_ventas' => [
                'valor'               => $totalMonto,
                'valor_prev_year'     => $montoYoY,
                'count'               => $totalCount,
                'variacion_pct'       => $variacionVentas,
                'variacion_anual_pct' => $variacionAnualVentas,
            ],
            'ticket_promedio' => [
                'valor'               => $ticketProm,
                'valor_prev_year'     => $ticketYoY,
                'variacion_pct'       => $variacionTicket,
                'variacion_anual_pct' => $variacionAnualTicket,
            ],
            'metodo_lider'                   => null,
            'metodo_lider_por_monto'         => null,
            'metodo_lider_por_transacciones' => null,
            'anulaciones' => [
                'count'   => $countAnuladas,
                'monto'   => $montoAnuladas,
                'percent' => $pctAnuladas,
            ],
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // DONUTS
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularDonuts(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        return [
            'estado_ventas'        => $this->donutEstadoVentas($inicio, $fin, $filtros),
            'ventas_por_categoria' => $this->donutVentasPorCategoria($inicio, $fin, $filtros),
        ];
    }

    private function donutEstadoVentas(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {

        $q = DB::table('ventas')
            ->selectRaw("estado, COUNT(id_venta) as count, SUM(total) as monto")
            ->groupBy('estado');

        if ($inicio !== null) {
            $q->where('fecha_hora', '>=', $inicio);
        }
        if ($fin !== null) {
            $q->where('fecha_hora', '<=', $fin);
        }
        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        $rows     = $q->get();
        $totalCnt = $rows->sum('count');

        $labels = [
            'completada' => 'Emitidos',
            'anulada'    => 'Anulados',
            'pendiente'  => 'Pendientes',
            'devuelta'   => 'Devueltos',
        ];

        return $rows->map(fn ($r) => [
            'nombre'  => $labels[$r->estado] ?? ucfirst($r->estado),
            'estado'  => $r->estado,                                   // string plano de la BD
            'count'   => (int) $r->count,
            'monto'   => round((float) $r->monto, 2),
            'percent' => $totalCnt > 0
                ? round(((float) $r->count / $totalCnt) * 100, 2)
                : 0.0,
        ])->values()->all();
    }

  
    private function donutVentasPorCategoria(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $rowsVariantes = $this->queryVentasPorCategoriaVariantes($inicio, $fin, $filtros)->get();
        $rowsPiezas    = $this->queryVentasPorCategoriaPiezas($inicio, $fin, $filtros)->get();

        $merged = $rowsVariantes->concat($rowsPiezas)
            ->groupBy('categoria')
            ->map(fn ($grupo, $categoria) => [
                'categoria' => $categoria,
                'monto'     => (float) $grupo->sum('monto'),
            ])
            ->sortByDesc('monto')
            ->values();

        $totalMonto = $merged->sum('monto');

        return $merged->map(fn ($r) => [
            'nombre'  => $r['categoria'],
            'monto'   => round($r['monto'], 2),
            'percent' => $totalMonto > 0
                ? round(($r['monto'] / $totalMonto) * 100, 1)
                : 0.0,
        ])->values()->all();
    }

    private function queryVentasPorCategoriaVariantes(?Carbon $inicio, ?Carbon $fin, array $filtros)
    {
        $q = DB::table('detalle_venta')
            ->join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->join('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->join('inventarios', 'categoria_inventarios.id_inventario', '=', 'inventarios.id_inventario')
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false)
            ->whereNotNull('detalle_venta.id_variante')
            ->selectRaw('inventarios.nombre as categoria, SUM(detalle_venta.subtotal) as monto')
            ->groupBy('inventarios.nombre');

        return $this->aplicarFiltrosComunesCategoria($q, $inicio, $fin, $filtros);
    }

    private function queryVentasPorCategoriaPiezas(?Carbon $inicio, ?Carbon $fin, array $filtros)
    {
        $q = DB::table('detalle_venta')
            ->join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
            ->join('piezas_unicas', 'detalle_venta.id_pieza', '=', 'piezas_unicas.id_pieza')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
            ->join('inventarios', 'categoria_inventarios.id_inventario', '=', 'inventarios.id_inventario')
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->where('detalle_venta.anulado', false)
            ->whereNotNull('detalle_venta.id_pieza')
            ->selectRaw('inventarios.nombre as categoria, SUM(detalle_venta.subtotal) as monto')
            ->groupBy('inventarios.nombre');

        return $this->aplicarFiltrosComunesCategoria($q, $inicio, $fin, $filtros);
    }

    private function aplicarFiltrosComunesCategoria($q, ?Carbon $inicio, ?Carbon $fin, array $filtros)
    {
        if ($inicio !== null) {
            $q->where('ventas.fecha_hora', '>=', $inicio);
        }
        if ($fin !== null) {
            $q->where('ventas.fecha_hora', '<=', $fin);
        }
        if (!empty($filtros['id_usuario'])) {
            $q->where('ventas.id_usuario', (int) $filtros['id_usuario']);
        }

        return $q;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // CURVA TEMPORAL
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularCurvaTemporal(
        ?Carbon $inicio,
        ?Carbon $fin,
        ?array  $rangoAnioAnterior,
        string  $granularidad,
        array   $filtros
    ): array {
        // En modo hora, usamos el método especializado que respeta el horario
        // de atención configurado en el sistema.
        if ($granularidad === 'hora') {
            return $this->calcularCurvaTemporalPorHora($inicio, $fin, $rangoAnioAnterior, $filtros);
        }

        $q = Venta::query()
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->aplicarFiltroFecha($q, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        switch ($granularidad) {
            case 'dia':
                $q->selectRaw("DATE(fecha_hora) as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw('DATE(fecha_hora)')
                  ->orderByRaw('DATE(fecha_hora)');
                break;

            case 'semana':
                $q->selectRaw("TO_CHAR(DATE_TRUNC('week', fecha_hora), 'YYYY-WW') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw("DATE_TRUNC('week', fecha_hora)")
                  ->orderByRaw("DATE_TRUNC('week', fecha_hora)");
                break;

            case 'mes':
            default:
                $q->selectRaw("TO_CHAR(DATE_TRUNC('month', fecha_hora), 'YYYY-MM') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw("DATE_TRUNC('month', fecha_hora)")
                  ->orderByRaw("DATE_TRUNC('month', fecha_hora)");
                break;
        }

        $rowsActual = $q->get();

        // Si hay rango del año anterior, consultamos las métricas comparativas del año pasado
        $rowsYoYMap = collect();
        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qYoY = Venta::query()
                ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->aplicarFiltroFecha($qYoY, 'fecha_hora', $inicioYoY, $finYoY);
            if (!empty($filtros['id_usuario'])) {
                $qYoY->where('id_usuario', (int) $filtros['id_usuario']);
            }

            switch ($granularidad) {
                case 'dia':
                    $qYoY->selectRaw("TO_CHAR(fecha_hora, 'MM-DD') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("TO_CHAR(fecha_hora, 'MM-DD')");
                    break;
                case 'semana':
                    $qYoY->selectRaw("TO_CHAR(DATE_TRUNC('week', fecha_hora), 'WW') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("DATE_TRUNC('week', fecha_hora)");
                    break;
                case 'mes':
                default:
                    $qYoY->selectRaw("TO_CHAR(DATE_TRUNC('month', fecha_hora), 'MM') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("DATE_TRUNC('month', fecha_hora)");
                    break;
            }
            $rowsYoYMap = $qYoY->get()->keyBy('label');
        }

        return $rowsActual->map(function ($r) use ($granularidad, $rowsYoYMap) {
            $rawLabel = (string) $r->label;
            $yoyKey = $rawLabel;
            if ($granularidad === 'dia' && strlen($rawLabel) >= 10) {
                $yoyKey = substr($rawLabel, 5); // MM-DD
            } elseif ($granularidad === 'semana' && str_contains($rawLabel, '-')) {
                $yoyKey = explode('-', $rawLabel)[1] ?? $rawLabel;
            } elseif ($granularidad === 'mes' && str_contains($rawLabel, '-')) {
                $yoyKey = explode('-', $rawLabel)[1] ?? $rawLabel;
            }

            $yoyData = $rowsYoYMap->get($yoyKey);

            return [
                'label'          => $rawLabel,
                'ventas'         => (int) $r->ventas,
                'monto'          => round((float) $r->monto, 2),
                'ventas_anterior'=> $yoyData ? (int) $yoyData->ventas : null,
                'monto_anterior' => $yoyData ? round((float) $yoyData->monto, 2) : null,
            ];
        })->values()->all();
    }

    /**
     * Curva temporal por hora del día.
     *
     * Genera TODOS los slots horarios dentro del horario de atención de la
     * tienda (desde hora_apertura hasta hora_cierre), leyendo ambos valores
     * de la tabla `configuracion`. Las horas sin ventas se incluyen con
     * monto = 0 y ventas = 0, de modo que el eje X del gráfico muestre siempre
     * el horario completo aunque no se haya vendido en alguna franja horaria.
     *
     * Ejemplo: apertura=09:00, cierre=20:00 → slots 09:00 10:00 ... 20:00
     */
    private function calcularCurvaTemporalPorHora(
        ?Carbon $inicio,
        ?Carbon $fin,
        ?array  $rangoAnioAnterior,
        array   $filtros
    ): array {
        // ── 1. Leer horario de atención desde configuracion ─────────────────────
        $configs = DB::table('configuracion')
            ->whereIn('clave', ['hora_apertura', 'hora_cierre'])
            ->pluck('valor', 'clave');

        // Parsear HH:mm → solo la hora entera (int)
        $horaApertura = (int) explode(':', $configs->get('hora_apertura', '08:00'))[0];
        $horaCierre   = (int) explode(':', $configs->get('hora_cierre',   '20:00'))[0];

        // Garantizar orden mínimo (apertura < cierre)
        if ($horaCierre <= $horaApertura) {
            $horaCierre = $horaApertura + 1;
        }

        // ── 2. Generar array de todos los slots de hora del horario ─────────────
        // Ejemplo: apertura=09, cierre=20 → ['09:00', '10:00', ..., '20:00']
        $allSlots = [];
        for ($h = $horaApertura; $h <= $horaCierre; $h++) {
            $allSlots[] = str_pad($h, 2, '0', STR_PAD_LEFT) . ':00';
        }

        // ── 3. Consultar ventas reales agrupadas por hora ───────────────────────
        $q = Venta::query()
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->selectRaw("TO_CHAR(fecha_hora, 'HH24:00') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
            ->groupByRaw("TO_CHAR(fecha_hora, 'HH24:00')")
            ->orderByRaw("TO_CHAR(fecha_hora, 'HH24:00')");

        $this->aplicarFiltroFecha($q, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        $rowsActual = $q->get()->keyBy('label');

        // ── 4. Consultar año anterior por hora (si aplica) ──────────────────────
        $rowsYoYMap = collect();
        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qYoY = Venta::query()
                ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
                ->selectRaw("TO_CHAR(fecha_hora, 'HH24:00') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                ->groupByRaw("TO_CHAR(fecha_hora, 'HH24:00')");
            $this->aplicarFiltroFecha($qYoY, 'fecha_hora', $inicioYoY, $finYoY);
            if (!empty($filtros['id_usuario'])) {
                $qYoY->where('id_usuario', (int) $filtros['id_usuario']);
            }
            $rowsYoYMap = $qYoY->get()->keyBy('label');
        }

        // ── 5. Combinar slots del horario con datos reales ──────────────────────
        // Las horas sin ventas obtienen monto=0, ventas=0 (no se omiten).
        return array_map(function (string $slot) use ($rowsActual, $rowsYoYMap) {
            $row    = $rowsActual->get($slot);
            $yoyRow = $rowsYoYMap->get($slot);

            return [
                'label'          => $slot,
                'ventas'         => $row ? (int) $row->ventas : 0,
                'monto'          => $row ? round((float) $row->monto, 2) : 0.0,
                'ventas_anterior'=> $yoyRow ? (int) $yoyRow->ventas : 0,
                'monto_anterior' => $yoyRow ? round((float) $yoyRow->monto, 2) : 0.0,
            ];
        }, $allSlots);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // RANKING DE VENDEDORES
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @return array{vendedores: array, total_vendedores: int}
     */
    private function calcularRankingVendedores(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $q = Venta::query()
            ->join('usuarios', 'ventas.id_usuario', '=', 'usuarios.id_usuario')
            ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->selectRaw('
                usuarios.id_usuario,
                usuarios.nombre,
                COUNT(ventas.id_venta)  as ventas_count,
                SUM(ventas.total)       as monto
            ')
            ->groupBy('usuarios.id_usuario', 'usuarios.nombre')
            ->orderByDesc('monto')
            ->limit(10);
        $this->aplicarFiltroFecha($q, 'ventas.fecha_hora', $inicio, $fin);

        $rows       = $q->get();
        $totalMonto = $rows->sum('monto');

        $vendedores = $rows->values()->map(fn ($r, $idx) => [
            'rank'          => $idx + 1,
            'id_usuario'    => (int) $r->id_usuario,
            'nombre'        => $r->nombre,
            'ventas_count'  => (int) $r->ventas_count,
            'monto'         => round((float) $r->monto, 2),
            'percent'       => $totalMonto > 0
                ? round(((float) $r->monto / $totalMonto) * 100, 1)
                : 0.0,
        ])->all();

        // Total real de vendedores distintos con ventas en el período — no limitado
        // a los 10 mostrados en el ranking. Así el frontend sabe si el top 10 es
        // la lista completa o solo una parte.
        $qTotalVendedores = Venta::query()
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->aplicarFiltroFecha($qTotalVendedores, 'fecha_hora', $inicio, $fin);
        $totalVendedores = (clone $qTotalVendedores)->distinct('id_usuario')->count('id_usuario');

        return [
            'vendedores'       => $vendedores,
            'total_vendedores' => $totalVendedores,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // TABLA PAGINADA
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerTabla(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $q = Venta::query()
            ->with([
                'usuario:id_usuario,nombre',
                'metodoPago:id_metodo_p,nombre',
                'detalles' => fn ($dq) => $dq
                    ->select('id_detalle_v', 'id_venta', 'id_variante', 'id_pieza', 'cantidad', 'precio_unitario', 'subtotal', 'anulado')
                    ->with([
                        'variante:id_variante,id_producto',
                        'variante.producto:id_producto,nombre_p',
                        'pieza:id_pieza,id_producto',
                        'pieza.producto:id_producto,nombre_p',
                    ]),
            ])
            ->orderByDesc('fecha_hora');

        $this->aplicarFiltroFecha($q, 'fecha_hora', $inicio, $fin);

        // ── Filtros opcionales ────────────────────────────────────────────────
        // Mapeo emitido/anulado (UI) ↔ completada/anulada (BD) centralizado en
        // MapeaEstadoUiTrait — ya no se traduce a mano aquí.
        if (!empty($filtros['estado']) && strtolower($filtros['estado']) !== 'todos') {
            $estadoDb = $this->mapEstadoUiADb($filtros['estado']);
            if ($estadoDb !== null) {
                $q->where('estado', $estadoDb);
            }
        }

        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $numeroBoleta = null;
            if (ctype_digit($term)) {
                $cleanNum = ltrim($term, '0') ?: '0';
                if (strlen($cleanNum) <= 9) {
                    $numeroBoleta = (int) $cleanNum;
                }
            } elseif (preg_match('/^#?(?:V|VENTA|BOL|TICKET)[-_]?(\d+)$/i', $term, $matches)) {
                $cleanNum = ltrim($matches[1], '0') ?: '0';
                if (strlen($cleanNum) <= 9) {
                    $numeroBoleta = (int) $cleanNum;
                }
            }

            $q->where(function ($sub) use ($term, $numeroBoleta) {
                if ($numeroBoleta !== null && $numeroBoleta > 0) {
                    $sub->where('numero_boleta', $numeroBoleta)
                        ->orWhere('id_venta', $numeroBoleta);
                } else {
                    $sub->whereRaw("CAST(numero_boleta AS TEXT) ILIKE ?", ["%{$term}%"])
                        ->orWhereRaw("CAST(id_venta AS TEXT) ILIKE ?", ["%{$term}%"]);
                }

                $sub->orWhereHas('usuario', function ($uq) use ($term) {
                        $uq->where('nombre', 'ILIKE', "%{$term}%");
                    })
                    ->orWhereHas('detalles.variante.producto', function ($pq) use ($term) {
                        $pq->where('nombre_p', 'ILIKE', "%{$term}%");
                    })
                    ->orWhereHas('detalles.pieza.producto', function ($pq) use ($term) {
                        $pq->where('nombre_p', 'ILIKE', "%{$term}%");
                    });
            });
        }

        // ── Ordenamiento seguro con whitelist ────────────────────────────────
        $sortBy  = $filtros['sort_by'] ?? 'fecha_hora';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc');
        $allowedSorts = ['fecha_hora', 'total', 'numero_boleta', 'id_venta', 'descuento'];
        if (in_array($sortBy, $allowedSorts, true)) {
            $q->reorder($sortBy, $sortDir);
        }

        $perPage    = max(1, min((int) ($filtros['per_page'] ?? 15), 100));
        $paginated  = $q->paginate($perPage);

        $data = collect($paginated->items())->map(function ($venta) {
            $items = $venta->detalles->map(function ($d) {
                $nombre = $d->variante?->producto?->nombre_p
                    ?? $d->pieza?->producto?->nombre_p
                    ?? '(Producto eliminado)';

                return [
                    'nombre'          => $nombre,
                    'cantidad'        => (int) $d->cantidad,
                    'precio_unitario' => (float) $d->precio_unitario,
                    'subtotal'        => (float) $d->subtotal,
                    'anulado'         => (bool) $d->anulado,
                ];
            })->values()->all();

            return [
                'id_venta'      => $venta->id_venta,
                'numero_boleta' => $venta->numero_boleta,
                'fecha_hora'    => $venta->fecha_hora?->toIso8601String(),
                'estado'        => $venta->estado instanceof \BackedEnum
                    ? $venta->estado->value
                    : $venta->estado,
                'total'         => (float) $venta->total,
                'subtotal'      => (float) $venta->subtotal,
                'descuento'     => (float) $venta->descuento,
                'monto_recibido'=> $venta->monto_recibido !== null ? (float) $venta->monto_recibido : null,
                'cambio'        => $venta->cambio !== null ? (float) $venta->cambio : null,
                'vendedor'      => $venta->usuario?->nombre,
                'metodo_pago'   => $venta->metodoPago?->nombre,
                'items'         => $items,
            ];
        })->all();

        return [
            'data' => $data,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'per_page'     => $paginated->perPage(),
                'total'        => $paginated->total(),
                'last_page'    => $paginated->lastPage(),
                'from'         => $paginated->firstItem(),
                'to'           => $paginated->lastItem(),
            ],
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // HELPERS PRIVADOS
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Base query con todos los filtros dimensionales opcionales ya aplicados
     * (menos el filtro de fechas, que cada método aplica con su propia columna).
     */
    private function baseQuery(array $filtros)
    {
        $q = Venta::query();

        if (!empty($filtros['id_usuario'])) {
            $q->where('ventas.id_usuario', (int) $filtros['id_usuario']);
        }

        return $q;
    }

    /**
     * Calcula la variación porcentual entre el valor actual y el anterior.
     * Retorna null si no hay valor anterior (evita división por cero y NaN en el frontend).
     */
    private function calcularVariacion(float $actual, float $anterior): ?float
    {
        if ($anterior == 0.0) {
            return null;
        }

        return round((($actual - $anterior) / $anterior) * 100, 1);
    }

    /**
     * Devuelve la descripción legible del período para incluir en la respuesta.
     */
    private function describePeriodo(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $periodo = $filtros['periodo'] ?? 'este_mes';

        $labels = [
            'hoy'          => 'Hoy',
            'esta_semana'  => 'Esta Semana',
            'este_mes'     => 'Este Mes',
            'este_anio'    => 'Este Año',
            'todo'         => 'Todo el historial',
            'personalizado'=> 'Rango personalizado',
        ];

        return [
            'label'  => $labels[$periodo] ?? 'Período personalizado',
            'inicio' => $inicio?->toDateString(),
            'fin'    => $fin?->toDateString(),
        ];
    }
}