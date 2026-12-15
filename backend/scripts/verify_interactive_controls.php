<?php
use App\Services\Reportes\ReporteVentasService;
use App\Services\Reportes\ReporteAlquileresService;

$ventasService = app(ReporteVentasService::class);
$alquileresService = app(ReporteAlquileresService::class);

echo "\n=== VERIFICACIÓN BACKEND FILTROS / BUSCADOR / ORDENAMIENTO ===\n\n";

$ok = fn($c) => $c ? "✅" : "❌";

// 1. Ventas: Búsqueda, Filtro Estado, Filtro Método Pago, Ordenamiento Total DESC
$dataVentas = $ventasService->obtener([
    'periodo'        => 'todo',
    'buscar'         => 'Vestido',
    'estado'         => 'completada',
    'id_metodo_pago' => 1, // Efectivo
    'sort_by'        => 'total',
    'sort_dir'       => 'desc',
    'page'           => 1,
    'per_page'       => 5,
]);

echo "1. Ventas con filtros combinados:\n";
echo "   - Total encontrados en query: " . $dataVentas['tabla']['meta']['total'] . "\n";
echo "   - Filas devueltas en página 1: " . count($dataVentas['tabla']['data']) . "\n";
if (count($dataVentas['tabla']['data']) > 0) {
    $f = $dataVentas['tabla']['data'][0];
    echo "   - Fila #1: ID: {$f['id_venta']} | Boleta: {$f['numero_boleta']} | Total: Bs {$f['total']} | Estado: {$f['estado']}\n";
}

// 2. Alquileres: Filtro estado 'atrasado' (derivado) + búsqueda + sort por total_alquiler asc
$dataAlq = $alquileresService->obtener([
    'periodo'  => 'todo',
    'estado'   => 'atrasado',
    'sort_by'  => 'total_alquiler',
    'sort_dir' => 'asc',
    'page'     => 1,
    'per_page' => 5,
]);

echo "\n2. Alquileres estado=atrasado (calculado):\n";
echo "   - Total atrasados encontrados: " . $dataAlq['tabla']['meta']['total'] . "\n";
echo "   - Filas devueltas en página 1: " . count($dataAlq['tabla']['data']) . "\n";
foreach ($dataAlq['tabla']['data'] as $a) {
    echo "   - ALQ #{$a['id_alquiler']}: Cliente: {$a['cliente']} | Estado: {$a['estado']} | Total: Bs {$a['total_alquiler']}\n";
}

echo "\n=== AUDITORÍA BACKEND COMPLETADA ===\n";
