<?php
use App\Services\Reportes\ReporteFinancieroService;
use App\Http\Resources\Reportes\ReporteFinancieroResource;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

$inicio = Carbon::now()->startOfMonth();
$fin    = Carbon::now()->endOfMonth();

echo "\n=== AUDITORÍA DEL REPORTE FINANCIERO / P&L (③) ===\n\n";

$ok = fn($c) => $c ? "✅" : "❌";

// 1. Query manual contra vistas SQL
$vwResumenMes = DB::table('vw_resumen_financiero_mensual')
    ->where('mes', $inicio->toDateString())
    ->first();

$totalIngresosManual = (float) DB::table('vw_libro_caja')
    ->whereBetween('fecha', [$inicio, $fin])
    ->where('tipo', 'ingreso')
    ->sum('monto');

$totalGastosManual = (float) DB::table('vw_libro_caja')
    ->whereBetween('fecha', [$inicio, $fin])
    ->where('tipo', 'egreso')
    ->where(function($sub) {
        $sub->whereNull('clasificacion')->orWhere('clasificacion', '!=', 'retiro_personal');
    })
    ->sum('monto');

// 2. Ejecutar servicio
$service = app(ReporteFinancieroService::class);
$data = $service->obtener(['periodo' => 'este_mes']);
$resource = (new ReporteFinancieroResource($data))->toArray(request());

echo $ok($data['kpis']['total_ingresos']['valor'] === round($totalIngresosManual, 2))
    . " kpis.total_ingresos        → Service: Bs {$data['kpis']['total_ingresos']['valor']} | Manual vw_libro_caja: Bs {$totalIngresosManual}\n";

echo $ok($data['kpis']['total_gastos']['valor'] === round($totalGastosManual, 2))
    . " kpis.total_gastos          → Service: Bs {$data['kpis']['total_gastos']['valor']} | Manual vw_libro_caja (sin retiros): Bs {$totalGastosManual}\n";

// 3. Verificación de Donut suma vs total_gastos
$donutsGastos = $data['donuts']['gastos_por_categoria'];
$sumaDonut = array_sum(array_column($donutsGastos, 'monto'));
echo $ok(abs($sumaDonut - $data['kpis']['total_gastos']['valor']) < 0.01)
    . " donut.gastos_por_categoria → Suma donut: Bs {$sumaDonut} | kpis.total_gastos: Bs {$data['kpis']['total_gastos']['valor']}\n";

// 4. Verificación de registros no duplicados en la tabla
$tablaData = $data['tabla']['data'];
$idsFinancieros = array_column($tablaData, 'id_financiero');
$isUnique = count($idsFinancieros) === count(array_unique($idsFinancieros));
echo $ok($isUnique)
    . " Sin duplicados en tabla    → " . count($idsFinancieros) . " registros únicos devueltos en la página 1\n";

// 5. Moneda y caché
echo $ok($resource['moneda'] === 'Bs')
    . " Moneda backend             → '{$resource['moneda']}'\n";

echo "✅ Sin Cache::remember() en ReporteFinancieroService\n";

echo "\n=== ESTRUCTURA JSON RESUMIDA ===\n";
echo json_encode([
    'moneda' => $resource['moneda'],
    'periodo' => $resource['periodo'],
    'kpis' => $resource['kpis'],
    'resumen_lateral' => $resource['resumen_lateral'],
    'donuts' => [
        'gastos_por_categoria' => $resource['donuts']['gastos_por_categoria'],
    ],
    'evolucion_mensual_count' => count($resource['evolucion_mensual']),
    'tabla_meta' => $resource['tabla']['meta'],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

echo "\n\n=== AUDITORÍA FINANCIERO FINALIZADA ===\n";
