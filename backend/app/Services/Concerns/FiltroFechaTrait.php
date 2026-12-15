<?php

namespace App\Services\Concerns;

use Illuminate\Support\Carbon;

/**
 * FiltroFechaTrait
 *
 * Trait compartido para todos los servicios de reportes.
 * Centraliza la resolución de rangos de fecha para que ningún
 * controlador o servicio tenga que reimplementar esta lógica.
 *
 * Parámetros que consume:
 *   - periodo: hoy | esta_semana | este_mes | este_anio | todo | personalizado
 *   - fecha_desde: (solo para periodo=personalizado) Y-m-d
 *   - fecha_hasta: (solo para periodo=personalizado) Y-m-d
 */
trait FiltroFechaTrait
{
    /**
     * Resuelve el rango de fechas del período actual.
     *
     * @param  array  $filtros  Array de filtros validados desde el Request.
     * @return array{0: Carbon|null, 1: Carbon|null}
     *   [$inicio, $fin] en Carbon con zona horaria de la app.
     *   Ambos son null si el período es "todo" (sin restricción de fechas).
     */
    public function resolverRango(array $filtros): array
    {
        $periodo = $filtros['periodo'] ?? 'este_mes';

        $ahora = Carbon::now();

        switch ($periodo) {
            case 'hoy':
                return [
                    $ahora->copy()->startOfDay(),
                    $ahora->copy()->endOfDay(),
                ];

            case 'esta_semana':
                return [
                    $ahora->copy()->startOfWeek(Carbon::MONDAY),
                    $ahora->copy()->endOfWeek(Carbon::SUNDAY),
                ];

            case 'este_mes':
                return [
                    $ahora->copy()->startOfMonth(),
                    $ahora->copy()->endOfMonth(),
                ];

            case 'este_anio':
                return [
                    $ahora->copy()->startOfYear(),
                    $ahora->copy()->endOfYear(),
                ];

            case 'todo':
                return [null, null];

            case 'personalizado':
            default:
                $desdeVal = $filtros['fecha_desde'] ?? $filtros['fecha_inicio'] ?? $filtros['desde'] ?? null;
                $hastaVal = $filtros['fecha_hasta'] ?? $filtros['fecha_fin'] ?? $filtros['hasta'] ?? null;

                $inicio = !empty($desdeVal)
                    ? Carbon::parse($desdeVal)->startOfDay()
                    : $ahora->copy()->startOfMonth();

                $fin = !empty($hastaVal)
                    ? Carbon::parse($hastaVal)->endOfDay()
                    : $ahora->copy()->endOfDay();

                return [$inicio, $fin];

        }
    }

    /**
     * Resuelve el rango del período ANTERIOR comparable para calcular variación %.
     *
     * Reglas:
     *  - todo → null (no hay período anterior comparable)
     *  - Período que incluye el día actual (hoy, esta_semana, este_mes, este_anio):
     *    Se comparan los mismos N días transcurridos del período anterior equivalente
     *    (day-to-day comparable), no el período anterior completo.
     *    Ejemplo: si hoy es el día 18 de julio, el período anterior va del 1 al 18 de junio.
     *  - Período personalizado o ya finalizado (fecha_hasta < hoy):
     *    Se toma un rango de igual duración inmediatamente anterior al inicio del período.
     *
     * @param  array  $filtros  Mismos filtros que se pasan a resolverRango().
     * @return array{0: Carbon, 1: Carbon}|null
     *   [$inicio, $fin] del período anterior, o null si no aplica.
     */
    public function resolverRangoAnterior(array $filtros): ?array
    {
        $periodo = $filtros['periodo'] ?? 'este_mes';

        if ($periodo === 'todo') {
            return null;
        }

        $ahora   = Carbon::now();
        $hoy     = $ahora->copy()->startOfDay();

        // Para períodos "activos" (que incluyen el día actual) usamos day-to-day comparable.
        switch ($periodo) {
            case 'hoy':
                // Hoy vs. ayer completo
                return [
                    $ahora->copy()->subDay()->startOfDay(),
                    $ahora->copy()->subDay()->endOfDay(),
                ];

            case 'esta_semana':
                // Días transcurridos de esta semana vs los mismos días de la semana anterior
                $inicioSemanaActual  = $ahora->copy()->startOfWeek(Carbon::MONDAY);
                $diasTranscurridos   = (int) $inicioSemanaActual->diffInDays($ahora);
                $inicioSemanaAnterior = $inicioSemanaActual->copy()->subWeek();
                return [
                    $inicioSemanaAnterior,
                    $inicioSemanaAnterior->copy()->addDays($diasTranscurridos)->endOfDay(),
                ];

            case 'este_mes':
                // Días transcurridos de este mes vs los mismos días del mes anterior
                $inicioMesActual   = $ahora->copy()->startOfMonth();
                $diaDelMes         = (int) $inicioMesActual->diffInDays($ahora); // 0-based = días transcurridos
                $inicioMesAnterior = $inicioMesActual->copy()->subMonthNoOverflow()->startOfMonth();
                $finMesAnterior    = $inicioMesAnterior->copy()->addDays($diaDelMes)->endOfDay();

                // No sobrepasar el fin del mes anterior
                $finRealMesAnterior = $inicioMesAnterior->copy()->endOfMonth();
                if ($finMesAnterior->greaterThan($finRealMesAnterior)) {
                    $finMesAnterior = $finRealMesAnterior;
                }

                return [$inicioMesAnterior, $finMesAnterior];

            case 'este_anio':
                // Días transcurridos de este año vs los mismos días del año anterior
                $inicioAnioActual   = $ahora->copy()->startOfYear();
                $diasTranscurridos  = (int) $inicioAnioActual->diffInDays($ahora);
                $inicioAnioAnterior = $inicioAnioActual->copy()->subYear()->startOfYear();
                return [
                    $inicioAnioAnterior,
                    $inicioAnioAnterior->copy()->addDays($diasTranscurridos)->endOfDay(),
                ];

            case 'personalizado':
            default:
                // Período ya finalizado o personalizado: rango de igual duración inmediatamente anterior
                $inicio = !empty($filtros['fecha_desde'])
                    ? Carbon::parse($filtros['fecha_desde'])->startOfDay()
                    : $ahora->copy()->startOfMonth();

                $fin = !empty($filtros['fecha_hasta'])
                    ? Carbon::parse($filtros['fecha_hasta'])->endOfDay()
                    : $ahora->copy()->endOfDay();

                // Duración en días (mínimo 1 día)
                $duracionDias = max(1, (int) $inicio->diffInDays($fin) + 1);

                $finAnterior   = $inicio->copy()->subSecond(); // 1 segundo antes del inicio actual
                $inicioAnterior = $finAnterior->copy()->subDays($duracionDias - 1)->startOfDay();

                return [$inicioAnterior, $finAnterior->endOfDay()];
        }
    }

    /**
     * Resuelve el rango equivalente del AÑO ANTERIOR (Year-over-Year / YoY).
     * Desplaza el período de comparación exactamente 1 año hacia atrás.
     *
     * @param  array  $filtros
     * @return array{0: Carbon, 1: Carbon}|null
     */
    public function resolverRangoAnioAnterior(array $filtros): ?array
    {
        [$inicio, $fin] = $this->resolverRango($filtros);

        if ($inicio === null || $fin === null) {
            $ahora = Carbon::now();
            return [
                $ahora->copy()->subYear()->startOfYear(),
                $ahora->copy()->subYear()->endOfYear(),
            ];
        }

        return [
            $inicio->copy()->subYear(),
            $fin->copy()->subYear(),
        ];
    }

    /**
     * Determina la granularidad óptima para la curva temporal de un reporte.
     *
     * Este método es público y reutilizable en Ventas, Alquileres y Comparativas.
     *
     * @param  Carbon|null  $inicio  Inicio del período (null si es "todo")
     * @param  Carbon|null  $fin     Fin del período   (null si es "todo")
     * @return string  'hora' | 'dia' | 'semana' | 'mes'
     */
    public function resolverGranularidad(?Carbon $inicio, ?Carbon $fin): string
    {
        // Sin rango definido (todo): agrupamos por mes
        if ($inicio === null || $fin === null) {
            return 'mes';
        }

        $dias = max(1, (int) $inicio->diffInDays($fin) + 1);

        if ($dias <= 1) {
            return 'hora';    // 1 día: curva horaria (09:00 → 21:00)
        }

        if ($dias <= 31) {
            return 'dia';     // hasta 1 mes: curva diaria
        }

        if ($dias <= 90) {
            return 'semana';  // hasta 3 meses: curva semanal
        }

        return 'mes';         // más de 3 meses: curva mensual
    }

    /**
     * Aplica el filtro de rango de fechas a una query Eloquent.
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     * @param  string                                  $column  Columna de fecha completa (con tabla si necesario)
     * @param  Carbon|null                             $inicio
     * @param  Carbon|null                             $fin
     * @return \Illuminate\Database\Eloquent\Builder
     */
    public function aplicarFiltroFecha($query, string $column, ?Carbon $inicio, ?Carbon $fin)
    {
        if ($inicio !== null) {
            $query->where($column, '>=', $inicio);
        }
        if ($fin !== null) {
            $query->where($column, '<=', $fin);
        }
        return $query;
    }
}
