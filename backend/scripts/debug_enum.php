<?php
// Debug: aislar el componente que falla
// php artisan tinker --execute="require 'scripts/debug_enum.php';"

use App\Models\Venta;
use App\Enums\EstadoVenta;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

$inicio = Carbon::now()->startOfMonth();
$fin    = Carbon::now()->endOfMonth();

echo "== Test 1: selectRaw con estado (posible conflicto con cast) ==\n";
try {
    $rows = Venta::query()
        ->selectRaw("estado, COUNT(id_venta) as count, SUM(total) as monto")
        ->groupBy('estado')
        ->whereBetween('fecha_hora', [$inicio, $fin])
        ->get();

    foreach ($rows as $r) {
        // El problema: $r->estado es un enum objeto, no string
        $estadoVal = $r->estado instanceof \BackedEnum ? $r->estado->value : $r->estado;
        echo "  estado={$estadoVal} count={$r->count} monto={$r->monto}\n";
    }
    echo "OK\n\n";
} catch (\Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n\n";
}

echo "== Test 2: DB::table sin cast de enum ==\n";
try {
    $rows = DB::table('ventas')
        ->selectRaw("estado, COUNT(id_venta) as count, SUM(total) as monto")
        ->groupBy('estado')
        ->whereBetween('fecha_hora', [$inicio, $fin])
        ->get();

    foreach ($rows as $r) {
        echo "  estado={$r->estado} count={$r->count} monto={$r->monto}\n";
    }
    echo "OK\n\n";
} catch (\Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n\n";
}

echo "== Test 3: ranking vendedores (join con usuarios) ==\n";
try {
    $rows = DB::table('ventas')
        ->join('usuarios', 'ventas.id_usuario', '=', 'usuarios.id_usuario')
        ->where('ventas.estado', EstadoVenta::COMPLETADA->value)
        ->whereBetween('ventas.fecha_hora', [$inicio, $fin])
        ->selectRaw('usuarios.id_usuario, usuarios.nombre, COUNT(ventas.id_venta) as ventas_count, SUM(ventas.total) as monto')
        ->groupBy('usuarios.id_usuario', 'usuarios.nombre')
        ->orderByDesc('monto')
        ->limit(3)
        ->get();

    foreach ($rows as $r) {
        echo "  [{$r->id_usuario}] {$r->nombre}: S/{$r->monto} ({$r->ventas_count} tx)\n";
    }
    echo "OK\n\n";
} catch (\Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n\n";
}

echo "== Test 4: donut ventas por categoria (union) ==\n";
try {
    $qVar = DB::table('detalle_venta')
        ->join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
        ->join('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
        ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
        ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
        ->where('ventas.estado', EstadoVenta::COMPLETADA->value)
        ->where('detalle_venta.anulado', false)
        ->whereNotNull('detalle_venta.id_variante')
        ->whereBetween('ventas.fecha_hora', [$inicio, $fin])
        ->selectRaw('categoria_inventarios.nombre as categoria, SUM(detalle_venta.subtotal) as monto')
        ->groupBy('categoria_inventarios.nombre');

    $qPiezas = DB::table('detalle_venta')
        ->join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
        ->join('piezas_unicas', 'detalle_venta.id_pieza', '=', 'piezas_unicas.id_pieza')
        ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
        ->join('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
        ->where('ventas.estado', EstadoVenta::COMPLETADA->value)
        ->where('detalle_venta.anulado', false)
        ->whereNotNull('detalle_venta.id_pieza')
        ->whereBetween('ventas.fecha_hora', [$inicio, $fin])
        ->selectRaw('categoria_inventarios.nombre as categoria, SUM(detalle_venta.subtotal) as monto')
        ->groupBy('categoria_inventarios.nombre');

    $rows = DB::table(
        $qVar->unionAll($qPiezas)->toBase()
    )
        ->selectRaw('categoria, SUM(monto) as monto')
        ->groupBy('categoria')
        ->orderByDesc('monto')
        ->get();

    foreach ($rows as $r) {
        echo "  {$r->categoria}: S/{$r->monto}\n";
    }
    echo "OK\n\n";
} catch (\Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n\n";
}

echo "== FIN DEBUG ==\n";
