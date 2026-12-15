<?php

use App\Services\Reportes\ReporteFinancieroService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

echo "\n=== PASO 3 Y 4: SENSIBILIDAD A CAMBIOS REALES Y EXCLUSIÓN DE RETIROS ===\n\n";

$service = app(ReporteFinancieroService::class);

// Estado inicial antes del test
$dataInitial = $service->obtener(['periodo' => 'este_mes']);
$ingresosAntes = $dataInitial['kpis']['total_ingresos']['valor'];
$gastosAntes   = $dataInitial['kpis']['total_gastos']['valor'];

echo "1. Estado Inicial:\n";
echo "   - Total Ingresos: Bs {$ingresosAntes}\n";
echo "   - Total Gastos:   Bs {$gastosAntes}\n";

// Buscar una categoría de egreso común
$catGasto = DB::table('categoria_financiero')->where('tipo', 'egreso')->where(function($s) {
    $s->whereNull('clasificacion')->orWhere('clasificacion', '!=', 'retiro_personal');
})->first();

$idCatGasto = $catGasto->id_movimiento;

// 3. Insertar movimiento de gasto de prueba (Bs 50.00)
$idFinancieroGasto = DB::table('movimiento_financiero')->insertGetId([
    'id_movimiento'      => $idCatGasto,
    'id_usuario'         => 1,
    'monto'              => 50.00,
    'descripcion'        => 'Gasto de prueba automatizado audit paso 3 TEST-AUDIT-001',
    'numero_comprobante' => 'TEST-AUDIT-001',
    'fecha'              => Carbon::now()->addSeconds(10)->toDateTimeString(),
], 'id_financiero');

$dataPostGasto = $service->obtener(['periodo' => 'este_mes']);
$gastosDespues = $dataPostGasto['kpis']['total_gastos']['valor'];

$okGasto = ($gastosDespues === ($gastosAntes + 50.00));
echo "\n2. Tras insertar movimiento de gasto (Bs 50.00):\n";
echo ($okGasto ? "✅" : "❌") . " kpis.total_gastos actualizado: Antes (Bs {$gastosAntes}) → Después (Bs {$gastosDespues})\n";

// Verificar mediante la API filtrada que el registro está presente en la base de datos
$dataSearch = $service->obtener(['periodo' => 'este_mes', 'buscar' => 'TEST-AUDIT-001']);
$okTabla = count($dataSearch['tabla']['data']) > 0 && $dataSearch['tabla']['data'][0]['id_financiero'] === $idFinancieroGasto;
echo ($okTabla ? "✅" : "❌") . " Nuevo movimiento aparece inmediatamente en tabla.data (ID #{$idFinancieroGasto})\n";


// 4. Insertar movimiento con clasificacion = 'retiro_personal' (Bs 100.00)
$catRetiro = DB::table('categoria_financiero')->where('clasificacion', 'retiro_personal')->first();
$idCatRetiro = $catRetiro->id_movimiento;

$idFinancieroRetiro = DB::table('movimiento_financiero')->insertGetId([
    'id_movimiento'      => $idCatRetiro,
    'id_usuario'         => 1,
    'monto'              => 100.00,
    'descripcion'        => 'Retiro personal de prueba audit paso 4',
    'numero_comprobante' => 'TEST-RETIRO-001',
    'fecha'              => Carbon::now()->addSeconds(20)->toDateTimeString(),
], 'id_financiero');

$dataPostRetiro = $service->obtener(['periodo' => 'este_mes']);
$gastosTrasRetiro = $dataPostRetiro['kpis']['total_gastos']['valor'];

$okRetiroExcluido = ($gastosTrasRetiro === $gastosDespues); // NO debe haber sumado los 100 Bs
echo "\n3. Tras insertar movimiento de Retiro Personal (Bs 100.00):\n";
echo ($okRetiroExcluido ? "✅" : "❌") . " kpis.total_gastos NO incluye el retiro personal (Mantiene Bs {$gastosTrasRetiro})\n";

// Limpieza de datos de prueba
DB::table('movimiento_financiero')->whereIn('id_financiero', [$idFinancieroGasto, $idFinancieroRetiro])->delete();

echo "\n=== FIN PASO 3 Y 4 ===\n";
