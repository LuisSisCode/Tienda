<?php
// Auditoría manual del endpoint /reportes/v2/ventas
// Ejecutar: php artisan tinker --execute="require('scripts/audit_ventas.php');"

use App\Models\Venta;
use App\Enums\EstadoVenta;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

$inicio = Carbon::now()->startOfMonth();
$fin    = Carbon::now()->endOfMonth();

echo "\n=== VERIFICACIÓN MANUAL — ESTE MES ===\n";
echo "Rango: {$inicio->toDateString()} → {$fin->toDateString()}\n\n";

// 1. KPI: total ventas completadas
$stats = Venta::where('estado', EstadoVenta::COMPLETADA->value)
    ->whereBetween('fecha_hora', [$inicio, $fin])
    ->selectRaw('SUM(total) as total_monto, COUNT(id_venta) as total_count')
    ->first();

$totalMonto = round((float)($stats->total_monto ?? 0), 2);
$totalCount = (int)($stats->total_count ?? 0);
$ticket     = $totalCount > 0 ? round($totalMonto / $totalCount, 2) : 0.0;

echo "[1] kpis.total_ventas.valor:  {$totalMonto}\n";
echo "[1] kpis.total_ventas.count:  {$totalCount}\n";
echo "[1] kpis.ticket_promedio:     {$ticket}\n\n";

// 2. donuts.metodos_pago — suma debe = total_ventas
$metodos = DB::table('ventas')
    ->join('metodo_pago', 'ventas.id_metodo_pago', '=', 'metodo_pago.id_metodo_p')
    ->where('ventas.estado', EstadoVenta::COMPLETADA->value)
    ->whereBetween('ventas.fecha_hora', [$inicio, $fin])
    ->selectRaw('metodo_pago.nombre, SUM(ventas.total) as monto, COUNT(ventas.id_venta) as cnt')
    ->groupBy('metodo_pago.nombre')
    ->get();

$sumaMetodos = 0;
echo "[2] donuts.metodos_pago:\n";
foreach ($metodos as $m) {
    echo "    {$m->nombre}: S/{$m->monto} ({$m->cnt} tx)\n";
    $sumaMetodos += $m->monto;
}
$sumaMetodos = round($sumaMetodos, 2);
echo "    SUMA: {$sumaMetodos} (debe ≈ {$totalMonto})\n";
echo "    MATCH: " . ($sumaMetodos === $totalMonto ? "✅ CORRECTO" : "❌ DIFERENCIA: " . ($sumaMetodos - $totalMonto)) . "\n\n";

// 3. tabla.meta.total — conteo real de ventas en el período (sin filtro de estado)
$tablaTotalTodas = Venta::whereBetween('fecha_hora', [$inicio, $fin])->count();
$tablaTotalComp  = Venta::where('estado', EstadoVenta::COMPLETADA->value)
    ->whereBetween('fecha_hora', [$inicio, $fin])->count();
echo "[3] tabla.meta.total (todas):        {$tablaTotalTodas}\n";
echo "[3] tabla.meta.total (completadas):  {$tablaTotalComp}\n\n";

// 4. ranking_vendedores top vendedor
$top = DB::table('ventas')
    ->join('usuarios', 'ventas.id_usuario', '=', 'usuarios.id_usuario')
    ->where('ventas.estado', EstadoVenta::COMPLETADA->value)
    ->whereBetween('ventas.fecha_hora', [$inicio, $fin])
    ->selectRaw('usuarios.id_usuario, usuarios.nombre, COUNT(ventas.id_venta) as cnt, SUM(ventas.total) as monto')
    ->groupBy('usuarios.id_usuario', 'usuarios.nombre')
    ->orderByDesc('monto')
    ->first();

if ($top) {
    echo "[4] ranking_vendedores.top: [{$top->id_usuario}] {$top->nombre} — S/{$top->monto} ({$top->cnt} ventas)\n\n";
} else {
    echo "[4] ranking_vendedores: SIN DATOS en este período\n\n";
}

// 5. Anuladas en el período
$statsAnul = Venta::where('estado', EstadoVenta::ANULADA->value)
    ->whereBetween('fecha_hora', [$inicio, $fin])
    ->selectRaw('COUNT(id_venta) as cnt, SUM(total) as monto')
    ->first();
echo "[5] kpis.anulaciones.count: " . (int)($statsAnul->cnt ?? 0) . "\n";
echo "[5] kpis.anulaciones.monto: " . round((float)($statsAnul->monto ?? 0), 2) . "\n\n";

// 6. Cache driver
$cacheDriver = config('cache.default');
echo "[6] Cache driver: {$cacheDriver}\n";
echo "[6] Cache::remember en service: NO (confirmado por revisión de código)\n\n";

echo "=== DATOS ESPERADOS EN EL ENDPOINT ===\n";
echo json_encode([
    'kpis' => [
        'total_ventas' => ['valor' => $totalMonto, 'count' => $totalCount],
        'ticket_promedio' => ['valor' => $ticket],
    ],
    'tabla_meta_total_todas' => $tablaTotalTodas,
    'tabla_meta_total_completadas' => $tablaTotalComp,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

echo "\n=== FIN DE AUDITORÍA ===\n";
