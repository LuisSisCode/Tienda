<?php

use App\Models\Alquiler;
use App\Models\Auditoria;
use App\Models\PiezaUnica;
use App\Http\Controllers\Admin\AlquilerController;
use App\Http\Requests\Alquiler\DevolverAlquilerRequest;
use App\Http\Requests\Alquiler\AplicarMultaAlquilerRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use App\Models\Usuario;

echo "\n=== VERIFICACIÓN PRUEBAS OPERATIVAS (OPCIÓN C) ===\n\n";

$ok = fn($c) => $c ? "✅" : "❌";

// Autenticar un usuario admin para que Auth::id() no sea null
$adminUser = Usuario::first();
if ($adminUser) {
    Auth::login($adminUser);
}

$controller = app(AlquilerController::class);

// 1. Buscar o resetear un alquiler de prueba
$alquiler = DB::table('alquileres')->where('estado', '!=', 'cancelado')->orderBy('id_alquiler', 'desc')->first();

if (!$alquiler) {
    echo "❌ No hay alquileres en la BD para probar.\n";
    exit(1);
}

$idAlquiler = $alquiler->id_alquiler;
echo "Probando sobre el Alquiler #{$idAlquiler} (Estado inicial: {$alquiler->estado})\n\n";

// Reset de estado inicial para la prueba
DB::table('alquileres')->where('id_alquiler', $idAlquiler)->update([
    'estado'                => 'activo',
    'fecha_devolucion_real' => null,
    'multa_retraso'          => 0,
    'multa_danio'            => 0,
]);

// 1. PRUEBA DEVOLVER ALQUILER
echo "--- Prueba 1: Marcar como Devuelto ---\n";
$reqDevolver = DevolverAlquilerRequest::create("/api/admin/alquileres/{$idAlquiler}/devolver", 'POST', [
    'condicion_devolucion' => 'Prenda devuelta en perfecto estado',
    'aplicar_multa_danio'  => false,
]);
$reqDevolver->setUserResolver(fn() => $adminUser);

try {
    $resDev = $controller->devolver($reqDevolver, $idAlquiler);
    $dataDev = json_decode($resDev->getContent(), true);

    $alqPost = DB::table('alquileres')->where('id_alquiler', $idAlquiler)->first();
    echo $ok($alqPost->estado === 'devuelto' && $alqPost->fecha_devolucion_real !== null)
        . " DB alquileres.estado = '{$alqPost->estado}', fecha_devolucion_real registrada\n";

    // Verificar que las piezas asociadas cambiaron a 'disponible'
    $detalles = DB::table('detalle_alquileres')->where('id_alquiler', $idAlquiler)->get();
    $piezasOk = true;
    foreach ($detalles as $det) {
        if ($det->id_pieza) {
            $stPieza = DB::table('piezas_unicas')->where('id_pieza', $det->id_pieza)->value('estado');
            if ($stPieza !== 'disponible') {
                $piezasOk = false;
            }
        }
    }
    echo $ok($piezasOk) . " Piezas únicas asociadas cambiaron a estado 'disponible'\n";

    // Auditoría
    $auditDev = Auditoria::where('tabla_afectada', 'alquileres')
        ->where('id_registro', $idAlquiler)
        ->where('accion', 'DEVOLVER')
        ->latest('id_auditoria')
        ->first();
    echo $ok($auditDev !== null) . " Auditoría registrada (id_auditoria: {$auditDev?->id_auditoria}, accion: 'DEVOLVER')\n";

} catch (\Exception $e) {
    echo "❌ Error en devolución: " . $e->getMessage() . "\n";
}

// 2. PRUEBA DE INTENTO DE RE-DEVOLUCIÓN (Debe responder 422)
echo "\n--- Prueba 2: Re-devolución sobre alquiler ya devuelto (Respuesta 422) ---\n";
try {
    $controller->devolver($reqDevolver, $idAlquiler);
    echo "❌ Falló: permitieron volver a devolver el alquiler devuelto.\n";
} catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
    echo $ok($e->getStatusCode() === 422)
        . " Rechazado correctamente con código 422: '{$e->getMessage()}'\n";
}

// 3. PRUEBA DE APLICAR MULTAS ACUMULATIVAS
echo "\n--- Prueba 3: Aplicar dos multas de retraso seguidas (Sumatoria) ---\n";
$reqMulta1 = AplicarMultaAlquilerRequest::create("/api/admin/alquileres/{$idAlquiler}/multa", 'POST', [
    'tipo'   => 'retraso',
    'monto'  => 50.00,
    'motivo' => 'Mora de 2 días',
]);
$reqMulta1->setUserResolver(fn() => $adminUser);

$reqMulta2 = AplicarMultaAlquilerRequest::create("/api/admin/alquileres/{$idAlquiler}/multa", 'POST', [
    'tipo'   => 'retraso',
    'monto'  => 30.00,
    'motivo' => 'Mora adicional de 1 día',
]);
$reqMulta2->setUserResolver(fn() => $adminUser);

try {
    $controller->aplicarMulta($reqMulta1, $idAlquiler);
    $controller->aplicarMulta($reqMulta2, $idAlquiler);

    $alqMultaPost = DB::table('alquileres')->where('id_alquiler', $idAlquiler)->first();
    $totalEsperado = 80.00;
    $multaReal = (float) $alqMultaPost->multa_retraso;

    echo $ok($multaReal === $totalEsperado)
        . " Multa acumulada correctamente (Esperado: Bs 80.00 | Real: Bs {$multaReal})\n";

    $auditMultaCount = Auditoria::where('tabla_afectada', 'alquileres')
        ->where('id_registro', $idAlquiler)
        ->where('accion', 'APLICAR_MULTA')
        ->count();
    echo $ok($auditMultaCount >= 2)
        . " Se registraron {$auditMultaCount} entradas de auditoría APLICAR_MULTA\n";

} catch (\Exception $e) {
    echo "❌ Error al aplicar multas: " . $e->getMessage() . "\n";
}

echo "\n=== VERIFICACIÓN PRUEBAS OPERATIVAS FINALIZADA ===\n";
