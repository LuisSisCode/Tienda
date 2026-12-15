<?php

namespace App\Services\Reportes;

use App\Services\Concerns\FiltroFechaTrait;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * ReporteAlquileresService
 *
 * Servicio dedicado al reporte ② de Alquileres.
 * Sigue el patrón arquitectónico del módulo de reportes.
 *
 * Método público principal: obtener(array $filtros): array
 */
class ReporteAlquileresService
{
    use FiltroFechaTrait;

    /**
     * Clave de configuración para la tarifa de mora diaria (Bs/día).
     * Ver obtenerTarifaMoraDiaria().
     */
    private const CLAVE_TARIFA_MORA = 'tarifa_mora_diaria';

    /**
     * Fallback SOLO si el negocio aún no configuró su tarifa real.
     * Se loguea como warning cada vez que se usa, para que no pase
     * desapercibido que falta cargar el dato real en `configuracion`.
     */
    private const TARIFA_MORA_FALLBACK = 20.00;

    /**
     * Genera el reporte completo de Alquileres.
     *
     * @param  array  $filtros  Filtros validados por IndexReporteRequest.
     * @return array  Datos listos para serializar por ReporteAlquileresResource.
     */
    public function obtener(array $filtros): array
    {
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);
        $granularidad      = $this->resolverGranularidad($inicio, $fin);

        $kpis                  = $this->calcularKpis($inicio, $fin, $rangoAnterior, $rangoAnioAnterior, $filtros);
        $donuts                = $this->calcularDonuts($inicio, $fin, $filtros);
        $curvaTemporal         = $this->calcularCurvaTemporal($inicio, $fin, $rangoAnioAnterior, $granularidad, $filtros);
        $bloqueAtrasados       = $this->obtenerBloqueAtrasados($filtros);
        $proximasDevoluciones  = $this->obtenerProximasDevoluciones();
        $tabla                 = $this->obtenerTabla($inicio, $fin, $filtros);

        return [
            'periodo'                 => $this->describePeriodo($inicio, $fin, $filtros),
            'granularidad'             => $granularidad,
            'kpis'                     => $kpis,
            'donuts'                   => $donuts,
            'curva_temporal'           => $curvaTemporal,
            'bloque_atrasados'         => $bloqueAtrasados,
            'proximas_devoluciones'    => $proximasDevoluciones['items'],
            'total_proximas_7_dias'    => $proximasDevoluciones['total'],
            'tabla'                    => $tabla,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // KPIs
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularKpis(?Carbon $inicio, ?Carbon $fin, ?array $rangoAnterior, ?array $rangoAnioAnterior, array $filtros): array
    {
        $ahora = Carbon::now();

        // 1. Alquileres Activos (en curso, no atrasados) — foto del momento actual
        $countActivos = $this->contarActivosEnInstante($ahora, $filtros);

        // 2. Alquileres Atrasados — foto del momento actual
        $countAtrasados = $this->contarAtrasadosEnInstante($ahora, $filtros);

        // 3. Alquileres Devueltos en el período
        $qDevueltos = DB::table('alquileres')
            ->where(function ($sub) {
                $sub->where('estado', 'devuelto')
                    ->orWhereNotNull('fecha_devolucion_real');
            });
        $this->aplicarFiltroFecha($qDevueltos, 'fecha_devolucion_real', $inicio, $fin);
        $this->aplicarFiltroUsuario($qDevueltos, $filtros);
        $countDevueltos = $qDevueltos->count();

        // 4. Ingresos por Alquiler (en el período)
        $qIngresos = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado');
        $this->aplicarFiltroFecha($qIngresos, 'fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($qIngresos, $filtros);

        $statsIngresos = $qIngresos->selectRaw('SUM(total_alquiler) as total_monto, COUNT(id_alquiler) as total_count')->first();
        $totalIngresos = (float) ($statsIngresos->total_monto ?? 0);
        $totalCount    = (int)   ($statsIngresos->total_count ?? 0);

        // Ingresos por Multas (retraso + daño) en el período
        $qMultas = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado');
        $this->aplicarFiltroFecha($qMultas, 'fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($qMultas, $filtros);
        $totalMultas = (float) $qMultas->sum(DB::raw('multa_retraso + multa_danio'));

        // 5. Ticket Promedio de Alquiler
        $ticketProm = $totalCount > 0 ? round($totalIngresos / $totalCount, 2) : 0.0;

        // 6. Total en Garantías Retenidas (garantías no devueltas de alquileres activos/atrasados)
        $qGarantias = DB::table('garantias_alquiler')
            ->join('alquileres', 'garantias_alquiler.id_garantia', '=', 'alquileres.id_garantia')
            ->where('garantias_alquiler.devuelto', false)
            ->whereNotIn('alquileres.estado', ['devuelto', 'cancelado']);
        $this->aplicarFiltroUsuario($qGarantias, $filtros, 'alquileres.id_usuario');

        $statsGarantias = $qGarantias->selectRaw('SUM(garantias_alquiler.monto) as total_monto, COUNT(garantias_alquiler.id_garantia) as count')->first();
        $garantiasMonto = (float) ($statsGarantias->total_monto ?? 0);
        $garantiasCount = (int)   ($statsGarantias->count ?? 0);

        // ── Período anterior para variación % ─────────────────────────────────
        $varIngresos  = null;
        $varDevueltos = null;
        $varTicket    = null;
        $varActivos   = null;
        $varAtrasados = null;
        $varMultas    = null;

        if ($rangoAnterior !== null) {
            [$inicioAnt, $finAnt] = $rangoAnterior;

            // Ingresos período anterior
            $qIngAnt = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $this->aplicarFiltroFecha($qIngAnt, 'fecha_alquiler', $inicioAnt, $finAnt);
            $this->aplicarFiltroUsuario($qIngAnt, $filtros);
            $statsAnt  = $qIngAnt->selectRaw('SUM(total_alquiler) as total_monto, COUNT(id_alquiler) as total_count')->first();
            $montoAnt  = (float) ($statsAnt->total_monto ?? 0);
            $countAnt  = (int)   ($statsAnt->total_count ?? 0);
            $ticketAnt = $countAnt > 0 ? round($montoAnt / $countAnt, 2) : 0.0;

            // Devueltos período anterior
            $qDevAnt = DB::table('alquileres')
                ->where(function ($sub) {
                    $sub->where('estado', 'devuelto')->orWhereNotNull('fecha_devolucion_real');
                });
            $this->aplicarFiltroFecha($qDevAnt, 'fecha_devolucion_real', $inicioAnt, $finAnt);
            $this->aplicarFiltroUsuario($qDevAnt, $filtros);
            $cntDevAnt = $qDevAnt->count();

            // Multas período anterior
            $qMultasAnt = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $this->aplicarFiltroFecha($qMultasAnt, 'fecha_alquiler', $inicioAnt, $finAnt);
            $this->aplicarFiltroUsuario($qMultasAnt, $filtros);
            $totalMultasAnt = (float) $qMultasAnt->sum(DB::raw('multa_retraso + multa_danio'));

            // Activos/Atrasados: reconstrucción histórica aproximada al cierre
            // del período anterior ($finAnt), ya que no tenemos tabla de
            // auditoría de cambios de estado. Se asume que un alquiler
            // 'cancelado' hoy ya lo estaba en ese instante (aproximación).
            $countActivosAnt   = $this->contarActivosEnInstante($finAnt, $filtros);
            $countAtrasadosAnt = $this->contarAtrasadosEnInstante($finAnt, $filtros);

            $varIngresos  = $this->calcularVariacion($totalIngresos, $montoAnt);
            $varDevueltos = $this->calcularVariacion($countDevueltos, $cntDevAnt);
            $varTicket    = $this->calcularVariacion($ticketProm, $ticketAnt);
            $varMultas    = $this->calcularVariacion($totalMultas, $totalMultasAnt);
            $varActivos   = $this->calcularVariacion($countActivos, $countActivosAnt);
            $varAtrasados = $this->calcularVariacion($countAtrasados, $countAtrasadosAnt);
        }

        // ── Período AÑO ANTERIOR (YoY) ─────────────────────────────────────────
        $varAnualIngresos  = null;
        $varAnualContratos = null;
        $totalIngresosYoY  = 0.0;

        if ($rangoAnioAnterior !== null) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qIngYoY = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $this->aplicarFiltroFecha($qIngYoY, 'fecha_alquiler', $inicioYoY, $finYoY);
            $this->aplicarFiltroUsuario($qIngYoY, $filtros);

            $statsYoY = $qIngYoY->selectRaw('SUM(total_alquiler) as total_monto, COUNT(id_alquiler) as total_count')->first();
            $totalIngresosYoY = (float) ($statsYoY->total_monto ?? 0);
            $totalCountYoY    = (int)   ($statsYoY->total_count ?? 0);

            $varAnualIngresos  = $this->calcularVariacion($totalIngresos, $totalIngresosYoY);
            $varAnualContratos = $this->calcularVariacion($totalCount, $totalCountYoY);
        }

        return [
            'activos' => [
                'valor'         => $countActivos,
                'variacion_pct' => $varActivos,
            ],
            'atrasados' => [
                'valor'         => $countAtrasados,
                'variacion_pct' => $varAtrasados,
                'label'         => $countAtrasados > 0 ? "{$countAtrasados} con mora activa" : "Al día sin mora",
            ],
            'devueltos' => [
                'valor'         => $countDevueltos,
                'variacion_pct' => $varDevueltos,
            ],
            'ingresos' => [
                'valor'               => $totalIngresos,
                'valor_prev_year'     => $totalIngresosYoY,
                'variacion_pct'       => $varIngresos,
                'variacion_anual_pct' => $varAnualIngresos,
            ],
            'contratos' => [
                'valor'               => $totalCount,
                'variacion_anual_pct' => $varAnualContratos,
            ],
            'ticket_promedio' => [
                'valor'         => $ticketProm,
                'variacion_pct' => $varTicket,
            ],
            'multas' => [
                'valor'         => $totalMultas,
                'variacion_pct' => $varMultas,
            ],
            'garantias_retenidas' => [
                'valor' => $garantiasMonto,
                'count' => $garantiasCount,
            ],
        ];
    }

    /**
     * Cuenta alquileres "activos" en un instante dado $t: iniciados antes de
     * $t, aún no devueltos a esa fecha, no cancelados, y con fecha estimada
     * de devolución >= $t (es decir, todavía dentro de plazo en ese momento).
     *
     * Nota: usamos el campo `estado` actual para filtrar cancelados por no
     * contar con historial de estados; es una aproximación razonable ya que
     * las cancelaciones son eventos poco frecuentes y casi siempre tempranos.
     */
    private function contarActivosEnInstante(Carbon $t, array $filtros): int
    {
        $q = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado')
            ->where('fecha_alquiler', '<=', $t)
            ->where(function ($sub) use ($t) {
                $sub->whereNull('fecha_devolucion_real')
                    ->orWhere('fecha_devolucion_real', '>', $t);
            })
            ->where('fecha_devolucion_estimada', '>=', $t);

        $this->aplicarFiltroUsuario($q, $filtros);

        return $q->count();
    }

    /**
     * Cuenta alquileres "atrasados" en un instante dado $t: iniciados antes
     * de $t, aún no devueltos a esa fecha, no cancelados, y con fecha
     * estimada de devolución < $t (ya vencidos en ese momento).
     */
    private function contarAtrasadosEnInstante(Carbon $t, array $filtros): int
    {
        $q = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado')
            ->where('fecha_alquiler', '<=', $t)
            ->where(function ($sub) use ($t) {
                $sub->whereNull('fecha_devolucion_real')
                    ->orWhere('fecha_devolucion_real', '>', $t);
            })
            ->where('fecha_devolucion_estimada', '<', $t);

        $this->aplicarFiltroUsuario($q, $filtros);

        return $q->count();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // DONUTS
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularDonuts(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        return [
            'estado_alquileres' => $this->donutEstadoAlquileres($inicio, $fin, $filtros),
            'tipo_garantia'     => $this->donutTipoGarantia($inicio, $fin, $filtros),
        ];
    }

    private function donutEstadoAlquileres(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $ahora = Carbon::now();

        // Leemos todos los alquileres del período
        $q = DB::table('alquileres');
        $this->aplicarFiltroFecha($q, 'fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($q, $filtros);

        $alquileres = $q->get(['estado', 'fecha_devolucion_estimada', 'fecha_devolucion_real']);

        $counts = [
            'Activos'    => 0,
            'Atrasados'  => 0,
            'Devueltos'  => 0,
            'Cancelados' => 0,
        ];

        foreach ($alquileres as $a) {
            $est = $a->estado;
            $fEst = $a->fecha_devolucion_estimada ? Carbon::parse($a->fecha_devolucion_estimada) : null;

            if ($est === 'cancelado') {
                $counts['Cancelados']++;
            } elseif ($est === 'devuelto' || $a->fecha_devolucion_real !== null) {
                $counts['Devueltos']++;
            } elseif ($fEst && $fEst->lessThan($ahora)) {
                $counts['Atrasados']++;
            } else {
                $counts['Activos']++;
            }
        }

        $total = array_sum($counts);
        $colors = [
            'Activos'    => '#10b981',
            'Atrasados'  => '#f43f5e',
            'Devueltos'  => '#64748b',
            'Cancelados' => '#f59e0b',
        ];

        $result = [];
        foreach ($counts as $nombre => $cnt) {
            $result[] = [
                'nombre'  => $nombre,
                'count'   => $cnt,
                'percent' => $total > 0 ? round(($cnt / $total) * 100, 1) : 0.0,
                'color'   => $colors[$nombre],
            ];
        }

        return $result;
    }

    /**
     * Distribución por tipo de garantía.
     *
     * Criterio único: SIEMPRE por monto (nunca por conteo, ni siquiera como
     * fallback). Si no hay monto registrado en el período, se muestra 0% en
     * todos los ítems en vez de recalcular por conteo — evita ambigüedad
     * sobre qué representa realmente el porcentaje mostrado.
     *
     * Recomendación pendiente de confirmación (NO implementada todavía):
     * estructurar `garantias_alquiler.detalle` (hoy texto libre) en
     * categorías predefinidas (ej. 'mancha', 'rotura', 'pieza_faltante',
     * 'otro') para poder analizar patrones de incidencias en el futuro sin
     * depender de parseo de texto libre. Requiere migración de esquema y
     * cambio en el formulario de captura — no tocar sin aprobación.
     */
    private function donutTipoGarantia(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $q = DB::table('garantias_alquiler')
            ->join('alquileres', 'garantias_alquiler.id_garantia', '=', 'alquileres.id_garantia')
            ->where('alquileres.estado', '!=', 'cancelado')
            ->selectRaw('garantias_alquiler.tipo, COUNT(garantias_alquiler.id_garantia) as count, SUM(garantias_alquiler.monto) as monto')
            ->groupBy('garantias_alquiler.tipo');

        $this->aplicarFiltroFecha($q, 'alquileres.fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($q, $filtros, 'alquileres.id_usuario');

        $rows       = $q->get();
        $totalMonto = (float) $rows->sum('monto');

        $labels = [
            'efectivo'         => 'Efectivo',
            'prenda_identidad' => 'Prenda DNI',
            'otro'             => 'Otro / Garantía',
        ];

        return $rows->map(fn ($r) => [
            'nombre'  => $labels[$r->tipo] ?? ucfirst($r->tipo),
            'tipo'    => $r->tipo,
            'count'   => (int) $r->count,
            'monto'   => round((float) ($r->monto ?? 0), 2),
            'percent' => $totalMonto > 0
                ? round(((float) ($r->monto ?? 0) / $totalMonto) * 100, 1)
                : 0.0,
        ])->values()->all();
    }



    // ──────────────────────────────────────────────────────────────────────────
    // CURVA TEMPORAL
    // ──────────────────────────────────────────────────────────────────────────

    private function calcularCurvaTemporal(?Carbon $inicio, ?Carbon $fin, ?array $rangoAnioAnterior, string $granularidad, array $filtros): array
    {
        $qIniciados = DB::table('alquileres')
            ->where('estado', '!=', 'cancelado');
        $this->aplicarFiltroFecha($qIniciados, 'fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($qIniciados, $filtros);

        $qDevueltos = DB::table('alquileres')
            ->whereNotNull('fecha_devolucion_real');
        $this->aplicarFiltroFecha($qDevueltos, 'fecha_devolucion_real', $inicio, $fin);
        $this->aplicarFiltroUsuario($qDevueltos, $filtros);

        $dateFormat = match ($granularidad) {
            'hora' => "TO_CHAR(fecha_alquiler, 'HH24:00')",
            'dia' => "DATE(fecha_alquiler)::text",
            'semana' => "TO_CHAR(DATE_TRUNC('week', fecha_alquiler), 'YYYY-WW')",
            default => "TO_CHAR(DATE_TRUNC('month', fecha_alquiler), 'YYYY-MM')",
        };

        $dateFormatDev = match ($granularidad) {
            'hora' => "TO_CHAR(fecha_devolucion_real, 'HH24:00')",
            'dia' => "DATE(fecha_devolucion_real)::text",
            'semana' => "TO_CHAR(DATE_TRUNC('week', fecha_devolucion_real), 'YYYY-WW')",
            default => "TO_CHAR(DATE_TRUNC('month', fecha_devolucion_real), 'YYYY-MM')",
        };

        $rowsIniciados = $qIniciados
            ->selectRaw("{$dateFormat} as label, COUNT(id_alquiler) as iniciados, SUM(total_alquiler) as monto")
            ->groupByRaw($dateFormat)
            ->orderByRaw($dateFormat)
            ->get()->keyBy('label');

        $rowsDevueltos = $qDevueltos
            ->selectRaw("{$dateFormatDev} as label, COUNT(id_alquiler) as devueltos")
            ->groupByRaw($dateFormatDev)
            ->orderByRaw($dateFormatDev)
            ->get()->keyBy('label');

        $allLabels = $rowsIniciados->keys()->merge($rowsDevueltos->keys())->unique()->sort()->values();

        // Si hay rango del año anterior, consultamos para el cruce YoY
        $rowsYoYMap = collect();
        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qYoY = DB::table('alquileres')->where('estado', '!=', 'cancelado');
            $this->aplicarFiltroFecha($qYoY, 'fecha_alquiler', $inicioYoY, $finYoY);
            $this->aplicarFiltroUsuario($qYoY, $filtros);

            $dateFormatYoY = match ($granularidad) {
                'hora' => "TO_CHAR(fecha_alquiler, 'HH24:00')",
                'dia' => "TO_CHAR(fecha_alquiler, 'MM-DD')",
                'semana' => "TO_CHAR(DATE_TRUNC('week', fecha_alquiler), 'WW')",
                default => "TO_CHAR(DATE_TRUNC('month', fecha_alquiler), 'MM')",
            };

            $rowsYoYMap = $qYoY->selectRaw("{$dateFormatYoY} as label, COUNT(id_alquiler) as iniciados, SUM(total_alquiler) as monto")
                ->groupByRaw($dateFormatYoY)
                ->get()->keyBy('label');
        }

        return $allLabels->map(function ($label) use ($rowsIniciados, $rowsDevueltos, $granularidad, $rowsYoYMap) {
            $ini = $rowsIniciados->get($label);
            $dev = $rowsDevueltos->get($label);

            $iniciados = (int) ($ini->iniciados ?? 0);
            $devueltos = (int) ($dev->devueltos ?? 0);

            $yoyKey = (string) $label;
            if ($granularidad === 'dia' && strlen($yoyKey) >= 10) {
                $yoyKey = substr($yoyKey, 5);
            } elseif ($granularidad === 'semana' && str_contains($yoyKey, '-')) {
                $yoyKey = explode('-', $yoyKey)[1] ?? $yoyKey;
            } elseif ($granularidad === 'mes' && str_contains($yoyKey, '-')) {
                $yoyKey = explode('-', $yoyKey)[1] ?? $yoyKey;
            }

            $yoyData = $rowsYoYMap->get($yoyKey);

            return [
                'label'              => (string) $label,
                'iniciados'          => $iniciados,
                'devueltos'          => $devueltos,
                'neto'               => $iniciados - $devueltos,
                'monto'              => round((float) ($ini->monto ?? 0), 2),
                'iniciados_anterior' => $yoyData ? (int) $yoyData->iniciados : 0,
                'monto_anterior'     => $yoyData ? round((float) $yoyData->monto, 2) : 0.0,
            ];
        })->all();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // BLOQUE ATRASADOS Y PRÓXIMAS DEVOLUCIONES
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerBloqueAtrasados(array $filtros): array
    {
        $ahora = Carbon::now();
        $tarifaMoraDiaria = $this->obtenerTarifaMoraDiaria();

        $q = DB::table('alquileres')
            ->join('clientes', 'alquileres.id_cliente', '=', 'clientes.id_cliente')
            ->whereNotIn('alquileres.estado', ['devuelto', 'cancelado'])
            ->where('alquileres.fecha_devolucion_estimada', '<', $ahora)
            ->select(
                'alquileres.id_alquiler',
                'alquileres.fecha_devolucion_estimada',
                'alquileres.multa_retraso',
                'alquileres.multa_danio',
                'clientes.nombre as cliente_nombre',
                'clientes.telefono as cliente_telefono'
            )
            ->orderBy('alquileres.fecha_devolucion_estimada', 'asc');

        $this->aplicarFiltroUsuario($q, $filtros, 'alquileres.id_usuario');

        $atrasados = $q->get();

        return $atrasados->map(function ($a) use ($ahora, $tarifaMoraDiaria) {
            $fEstimada = Carbon::parse($a->fecha_devolucion_estimada);
            $diasAtraso = max(1, (int) $fEstimada->diffInDays($ahora));

            // Obtener producto principal alquilado
            $producto = DB::table('detalle_alquileres')
                ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
                ->where('detalle_alquileres.id_alquiler', $a->id_alquiler)
                ->value('productos.nombre_p') ?? 'Prenda de Alquiler';

            $esAplicada = (float) $a->multa_retraso > 0;
            $multaMonto = (float) ($esAplicada ? $a->multa_retraso : ($diasAtraso * $tarifaMoraDiaria));

            return [
                'id_alquiler'               => $a->id_alquiler,
                'id'                        => "#ALQ-{$a->id_alquiler}",
                'cliente'                   => $a->cliente_nombre,
                'telefono'                  => $a->cliente_telefono ?? 'Sin teléfono',
                'producto'                  => $producto,
                'fecha_devolucion_estimada' => $fEstimada->toIso8601String(),
                'dias_atraso'               => $diasAtraso,
                'daysOverdue'               => $diasAtraso,
                'multa_monto'               => $multaMonto,
                'multa_estimada'            => $multaMonto,
                'fineAmount'                => $multaMonto,
                'es_estimada'               => !$esAplicada,
            ];
        })->all();
    }

    /**
     * Obtiene la tarifa de mora diaria real del negocio desde `configuracion`
     * (clave = 'tarifa_mora_diaria'). Si no existe todavía, usa un valor de
     * respaldo pero deja constancia en el log — el número visto por la
     * dueña nunca debe ser un placeholder silencioso.
     */
    private function obtenerTarifaMoraDiaria(): float
    {
        $valor = DB::table('configuracion')
            ->where('clave', self::CLAVE_TARIFA_MORA)
            ->value('valor');

        if ($valor === null) {
            Log::warning('Reporte Alquileres: falta configurar "tarifa_mora_diaria" en la tabla configuracion. Usando valor de respaldo.', [
                'fallback' => self::TARIFA_MORA_FALLBACK,
            ]);

            return self::TARIFA_MORA_FALLBACK;
        }

        return (float) $valor;
    }

    /**
     * @return array{items: array, total: int}
     */
    private function obtenerProximasDevoluciones(int $limite = 5): array
    {
        $ahora = Carbon::now();
        $limiteFecha = $ahora->copy()->addDays(7);

        $baseQuery = fn () => DB::table('alquileres')
            ->whereNotIn('alquileres.estado', ['devuelto', 'cancelado'])
            ->whereBetween('alquileres.fecha_devolucion_estimada', [$ahora, $limiteFecha]);

        // Total real dentro de la ventana de 7 días (independiente del límite mostrado)
        $totalEnVentana = $baseQuery()->count();

        $returns = $baseQuery()
            ->join('clientes', 'alquileres.id_cliente', '=', 'clientes.id_cliente')
            ->select(
                'alquileres.id_alquiler',
                'alquileres.fecha_devolucion_estimada',
                'clientes.nombre as cliente_nombre',
                'clientes.telefono as cliente_telefono'
            )
            ->orderBy('alquileres.fecha_devolucion_estimada', 'asc')
            ->limit(max(1, $limite))
            ->get();

        $items = $returns->map(function ($r) use ($ahora) {
            $fEstimada = Carbon::parse($r->fecha_devolucion_estimada);
            $diasRestantes = (int) $ahora->diffInDays($fEstimada);

            $producto = DB::table('detalle_alquileres')
                ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
                ->where('detalle_alquileres.id_alquiler', $r->id_alquiler)
                ->value('productos.nombre_p') ?? 'Prenda de Alquiler';

            $badgeText = $diasRestantes === 0 ? 'Hoy' : ($diasRestantes === 1 ? 'Mañana' : "En {$diasRestantes} días");
            $badgeColor = $diasRestantes === 0
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : 'bg-amber-100 text-amber-800 border-amber-200';

            return [
                'id_alquiler'               => $r->id_alquiler,
                'id'                        => "#ALQ-{$r->id_alquiler}",
                'client'                    => $r->cliente_nombre,
                'phone'                     => $r->cliente_telefono ?? '',
                'product'                   => $producto,
                'fecha_devolucion_estimada' => $fEstimada->toIso8601String(),
                'statusBadge'               => $badgeText,
                'badgeColor'                => $badgeColor,
            ];
        })->all();

        return [
            'items' => $items,
            'total' => $totalEnVentana,
        ];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // TABLA PAGINADA
    // ──────────────────────────────────────────────────────────────────────────

    private function obtenerTabla(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $ahora = Carbon::now();

        $q = DB::table('alquileres')
            ->join('clientes', 'alquileres.id_cliente', '=', 'clientes.id_cliente')
            ->leftJoin('usuarios', 'alquileres.id_usuario', '=', 'usuarios.id_usuario')
            ->leftJoin('garantias_alquiler', 'alquileres.id_garantia', '=', 'garantias_alquiler.id_garantia')
            ->select(
                'alquileres.*',
                'clientes.nombre as cliente_nombre',
                'clientes.telefono as cliente_telefono',
                'usuarios.nombre as vendedor_nombre',
                'garantias_alquiler.tipo as garantia_tipo',
                'garantias_alquiler.monto as garantia_monto',
                'garantias_alquiler.devuelto as garantia_devueltos',
                // NOTA: garantia_detalle es texto libre. Ver recomendación de
                // estructuración en donutTipoGarantia() — pendiente de
                // aprobación antes de tocar el esquema.
                'garantias_alquiler.detalle as garantia_detalle'
            )
            ->orderBy('alquileres.fecha_alquiler', 'desc');

        $this->aplicarFiltroFecha($q, 'alquileres.fecha_alquiler', $inicio, $fin);
        $this->aplicarFiltroUsuario($q, $filtros, 'alquileres.id_usuario');

        // Filtro por estado
        if (!empty($filtros['estado']) && $filtros['estado'] !== 'todos') {
            $st = strtolower($filtros['estado']);
            if ($st === 'atrasado') {
                $q->whereNotIn('alquileres.estado', ['devuelto', 'cancelado'])
                  ->where('alquileres.fecha_devolucion_estimada', '<', $ahora);
            } elseif ($st === 'activo') {
                $q->whereNotIn('alquileres.estado', ['devuelto', 'cancelado'])
                  ->where('alquileres.fecha_devolucion_estimada', '>=', $ahora);
            } else {
                $q->where('alquileres.estado', $st);
            }
        }

        // Búsqueda por texto (ID, cliente, teléfono o nombre de producto)
        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $q->where(function ($sub) use ($term) {
                $sub->where('clientes.nombre', 'ILIKE', "%{$term}%")
                    ->orWhere('clientes.telefono', 'ILIKE', "%{$term}%")
                    ->orWhereRaw("CAST(alquileres.id_alquiler AS TEXT) ILIKE ?", ["%{$term}%"])
                    ->orWhereExists(function ($ex) use ($term) {
                        $ex->select(DB::raw(1))
                           ->from('detalle_alquileres')
                           ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                           ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
                           ->whereColumn('detalle_alquileres.id_alquiler', 'alquileres.id_alquiler')
                           ->where('productos.nombre_p', 'ILIKE', "%{$term}%");
                    });
            });
        }

        // Ordenamiento seguro con whitelist
        $sortBy  = $filtros['sort_by'] ?? 'fecha_alquiler';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc');
        $allowedSorts = ['fecha_alquiler', 'fecha_devolucion_estimada', 'total_alquiler', 'id_alquiler'];
        if (in_array($sortBy, $allowedSorts, true)) {
            $q->orderBy("alquileres.{$sortBy}", $sortDir);
        }

        $perPage   = max(1, min((int) ($filtros['per_page'] ?? 15), 100));
        $page      = max(1, (int) ($filtros['page'] ?? 1));
        $total     = $q->count();
        $lastPage  = max(1, (int) ceil($total / $perPage));

        $alquileres = $q->skip(($page - 1) * $perPage)->take($perPage)->get();

        $data = $alquileres->map(function ($a) use ($ahora) {
            $est = $a->estado;
            $fEst = $a->fecha_devolucion_estimada ? Carbon::parse($a->fecha_devolucion_estimada) : null;

            // Estado derivado
            if ($est === 'cancelado') {
                $estadoCalculado = 'cancelado';
            } elseif ($est === 'devuelto' || $a->fecha_devolucion_real !== null) {
                $estadoCalculado = 'devuelto';
            } elseif ($fEst && $fEst->lessThan($ahora)) {
                $estadoCalculado = 'atrasado';
            } else {
                $estadoCalculado = 'activo';
            }

            // Cargar items de detalle
            $items = DB::table('detalle_alquileres')
                ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
                ->where('detalle_alquileres.id_alquiler', $a->id_alquiler)
                ->select(
                    'detalle_alquileres.id_pieza',
                    'productos.nombre_p as nombre',
                    'detalle_alquileres.precio_alquiler',
                    'detalle_alquileres.condicion_entrega',
                    'detalle_alquileres.condicion_devolucion'
                )->get()->map(fn ($i) => [
                    'id_pieza'             => $i->id_pieza,
                    'nombre'               => $i->nombre,
                    'precio_alquiler'      => (float) $i->precio_alquiler,
                    'condicion_entrega'    => $i->condicion_entrega ?? 'Buena',
                    'condicion_devolucion' => $i->condicion_devolucion ?? 'Pendiente',
                ])->all();

            $multas = round((float) ($a->multa_retraso + $a->multa_danio), 2);

            return [
                'id_alquiler'               => $a->id_alquiler,
                'id'                        => "#ALQ-{$a->id_alquiler}",
                'cliente'                   => $a->cliente_nombre,
                'telefono'                  => $a->cliente_telefono,
                'vendedor'                  => $a->vendedor_nombre ?? 'Admin',
                'fecha_alquiler'            => Carbon::parse($a->fecha_alquiler)->toIso8601String(),
                'fecha_devolucion_estimada' => Carbon::parse($a->fecha_devolucion_estimada)->toIso8601String(),
                'fecha_devolucion_real'     => $a->fecha_devolucion_real ? Carbon::parse($a->fecha_devolucion_real)->toIso8601String() : null,
                'estado'                    => $estadoCalculado,
                'multas'                    => $multas,
                'multa_retraso'             => (float) $a->multa_retraso,
                'multa_danio'               => (float) $a->multa_danio,
                'total_alquiler'            => (float) $a->total_alquiler,
                'total'                     => (float) $a->total_alquiler,
                'garantia' => [
                    'tipo'     => $a->garantia_tipo ?? 'efectivo',
                    'monto'    => (float) ($a->garantia_monto ?? 0),
                    'devuelto' => (bool) ($a->garantia_devueltos ?? false),
                    'detalle'  => $a->garantia_detalle ?? '',
                ],
                'items' => $items,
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

    // ──────────────────────────────────────────────────────────────────────────
    // HELPERS PRIVADOS
    // ──────────────────────────────────────────────────────────────────────────

    private function aplicarFiltroUsuario($query, array $filtros, string $columna = 'id_usuario'): void
    {
        if (!empty($filtros['id_usuario'])) {
            $query->where($columna, (int) $filtros['id_usuario']);
        }
    }

    private function calcularVariacion(float $actual, float $anterior): ?float
    {
        if ($anterior == 0.0) {
            return null;
        }

        return round((($actual - $anterior) / $anterior) * 100, 1);
    }

    private function describePeriodo(?Carbon $inicio, ?Carbon $fin, array $filtros): array
    {
        $periodo = $filtros['periodo'] ?? 'este_mes';

        $labels = [
            'hoy'           => 'Hoy',
            'esta_semana'   => 'Esta Semana',
            'este_mes'      => 'Este Mes',
            'este_anio'     => 'Este Año',
            'todo'          => 'Todo el historial',
            'personalizado' => 'Rango personalizado',
        ];

        return [
            'label'  => $labels[$periodo] ?? 'Período personalizado',
            'inicio' => $inicio?->toDateString(),
            'fin'    => $fin?->toDateString(),
        ];
    }
}