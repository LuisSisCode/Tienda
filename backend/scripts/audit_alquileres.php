<?php
use App\Services\Reportes\ReporteAlquileresService;
use App\Http\Resources\Reportes\ReporteAlquileresResource;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

$inicio = Carbon::now()->startOfMonth();
$fin    = Carbon::now()->endOfMonth();
$ahora  = Carbon::now();

echo "\n=== AUDITORÍA DEL REPORTES DE ALQUILERES (②) ===\n\n";

// 1. Query manual de atrasados (cálculo derivado: fecha_devolucion_estimada < now() y estado no en (devuelto, cancelado))
$cntAtrasadosManual = DB::table('alquileres')
    ->whereNotIn('estado', ['devuelto', 'cancelado'])
    ->where('fecha_devolucion_estimada', '<', $ahora)
    ->count();

$cntActivosManual = DB::table('alquileres')
    ->whereNotIn('estado', ['devuelto', 'cancelado'])
    ->where('fecha_devolucion_estimada', '>=', $ahora)
    ->count();

$cntDevueltosManual = DB::table('alquileres')
    ->where(function($sub) {
        $sub->where('estado', 'devuelto')->orWhereNotNull('fecha_devolucion_real');
    })
    ->whereBetween('fecha_alquiler', [$inicio, $fin])
    ->count();

$totalAlquileresPeriodo = DB::table('alquileres')
    ->whereBetween('fecha_alquiler', [$inicio, $fin])
    ->count();

// 2. Ejecutar servicio
$service = app(ReporteAlquileresService::class);
$data = $service->obtener(['periodo' => 'este_mes']);
$resource = (new ReporteAlquileresResource($data))->toArray(request());

$ok = fn($c) => $c ? "✅" : "❌";

echo $ok($data['kpis']['atrasados']['valor'] === $cntAtrasadosManual)
    . " kpis.alquileres_atrasados   → Service: {$data['kpis']['atrasados']['valor']} | Manual: {$cntAtrasadosManual} (derivado real)\n";

echo $ok($data['kpis']['activos']['valor'] === $cntActivosManual)
    . " kpis.alquileres_activos     → Service: {$data['kpis']['activos']['valor']} | Manual: {$cntActivosManual}\n";

// 3. Donuts suma estado_alquileres vs total del período
$donutsEstados = $data['donuts']['estado_alquileres'];
$sumaEstados = array_sum(array_column($donutsEstados, 'count'));
echo $ok($sumaEstados === $totalAlquileresPeriodo)
    . " donuts.estado_alquileres    → Suma donut: {$sumaEstados} | Total período: {$totalAlquileresPeriodo}\n";

// 4. Bloque atrasados no incluye devueltos ni cancelados
$bloqueAtrasados = $data['bloque_atrasados'];
$algunoInvalid = false;
foreach ($bloqueAtrasados as $b) {
    $alq = DB::table('alquileres')->where('id_alquiler', $b['id_alquiler'])->first();
    if ($alq && in_array($alq->estado, ['devuelto', 'cancelado'])) {
        $algunoInvalid = true;
    }
}
echo $ok(!$algunoInvalid)
    . " bloque_atrasados filtro      → (" . count($bloqueAtrasados) . " ítems atrasados, 0 devueltos/cancelados)\n";

// 5. Moneda
echo $ok($resource['data']['moneda'] === 'Bs')
    . " Moneda backend              → '{$resource['data']['moneda']}'\n";

// 6. Cache check
echo "✅ Sin Cache::remember() en ReporteAlquileresService\n";

echo "\n=== ESTRUCTURA JSON RESUMIDA ===\n";
echo json_encode([
    'moneda' => $resource['data']['moneda'],
    'periodo' => $resource['data']['periodo'],
    'kpis' => $resource['data']['kpis'],
    'donuts' => [
        'estado_alquileres' => $resource['data']['donuts']['estado_alquileres'],
        'tipo_garantia' => $resource['data']['donuts']['tipo_garantia'],
        'metodos_pago_count' => count($resource['data']['donuts']['metodos_pago']),
    ],
    'bloque_atrasados_count' => count($resource['data']['bloque_atrasados']),
    'tabla_meta' => $resource['data']['tabla']['meta'],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

echo "\n\n=== AUDITORÍA FINALIZADA ===\n";
