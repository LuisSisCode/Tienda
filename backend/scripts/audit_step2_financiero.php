<?php

use App\Services\Reportes\ReporteFinancieroService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

echo "\n=== PASO 2: PRUEBA CON DATOS REALES CONOCIDOS ===\n\n";

$inicioMes = Carbon::now()->startOfMonth()->toDateString();

// Query 1: vw_resumen_financiero_mensual
$vwResumen = DB::select("SELECT * FROM vw_resumen_financiero_mensual WHERE mes = date_trunc('month', CURRENT_DATE)::date");

// Query 2: vw_libro_caja egresos por categoría
$vwGastosCat = DB::select("SELECT categoria, tipo, SUM(monto) as total FROM vw_libro_caja WHERE fecha >= date_trunc('month', CURRENT_DATE) AND tipo = 'egreso' GROUP BY categoria, tipo");

// Query 3: Count total en vw_libro_caja
$vwCountTotal = DB::select("SELECT COUNT(*) as total FROM vw_libro_caja WHERE fecha >= date_trunc('month', CURRENT_DATE)");

// Respuesta API
$service = app(ReporteFinancieroService::class);
$apiResponse = $service->obtener(['periodo' => 'este_mes']);

echo "1. Query vw_resumen_financiero_mensual:\n";
print_r($vwResumen);

echo "\n2. Query vw_libro_caja (Gastos por Categoría):\n";
print_r($vwGastosCat);

echo "\n3. Query vw_libro_caja (Total registros):\n";
print_r($vwCountTotal);

echo "\n4. Comparación con API Response:\n";
echo " - KPI Total Ingresos (API): Bs " . $apiResponse['kpis']['total_ingresos']['valor'] . "\n";
echo " - KPI Total Gastos (API):   Bs " . $apiResponse['kpis']['total_gastos']['valor'] . "\n";
echo " - KPI Balance Neto (API):    Bs " . $apiResponse['kpis']['balance_neto']['valor'] . "\n";
echo " - Tabla Total (API):         " . $apiResponse['tabla']['meta']['total'] . " registros\n";

$ingresosReal = (float) ($vwResumen[0]->ingresos_totales ?? 0);
$gastosReal   = (float) (($vwResumen[0]->gastos_corrientes ?? 0) + ($vwResumen[0]->gastos_no_corrientes ?? 0));
$balanceReal  = $ingresosReal - $gastosReal;
$countReal    = (int) ($vwCountTotal[0]->total ?? 0);

echo "\nFórmula Balance Neto: Ingresos (" . $apiResponse['kpis']['total_ingresos']['valor'] . ") - Gastos (" . $apiResponse['kpis']['total_gastos']['valor'] . ") = " . $apiResponse['kpis']['balance_neto']['valor'] . "\n";

echo "\n=== FIN PASO 2 ===\n";
