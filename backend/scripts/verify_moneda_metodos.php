<?php
// Verification script for Currency and Payment Methods Catalog
use App\Services\Reportes\ReporteVentasService;
use App\Http\Resources\Reportes\ReporteVentasResource;

$service = app(ReporteVentasService::class);
$data = $service->obtener(['periodo' => 'este_mes']);
$resource = (new ReporteVentasResource($data))->toArray(request());

echo "\n=== VERIFICACIÓN DE MONEDA ===\n\n";

$currencyConfig = config('app.currency_symbol');
echo "1. Config app.currency_symbol: '{$currencyConfig}'\n";
echo "   Resource moneda: '{$resource['data']['moneda']}'\n";
echo "   Resource moneda_iso: '{$resource['data']['moneda_iso']}'\n\n";

echo "\n=== FIN VERIFICACIÓN ===\n";
