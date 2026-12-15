<?php
// Debug detallado con stacktrace completo
// php artisan tinker --execute="require 'scripts/debug_trace.php';"

try {
    $service = app(\App\Services\Reportes\ReporteVentasService::class);
    $data    = $service->obtener(['periodo' => 'este_mes']);
    echo "OK - sin errores\n";
    echo "total_ventas: " . $data['kpis']['total_ventas']['valor'] . "\n";
} catch (\Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    echo "En: " . $e->getFile() . ":" . $e->getLine() . "\n";
    echo "\nStacktrace (primeras 10 líneas):\n";
    $trace = explode("\n", $e->getTraceAsString());
    echo implode("\n", array_slice($trace, 0, 10));
}
