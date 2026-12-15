<?php

use Illuminate\Database\Migrations\Migration;
use App\Models\Venta;
use App\Enums\EstadoVenta;

return new class extends Migration
{
    public function up(): void
    {
        // Obtener todas las ventas completadas que tienen devoluciones
        $ventas = Venta::where('estado', EstadoVenta::COMPLETADA->value)
            ->whereHas('devoluciones')
            ->get();

        foreach ($ventas as $venta) {
            $todosDevueltos = true;
            foreach ($venta->detalles as $detalle) {
                $cantidadYaDevuelta = $detalle->devoluciones()->sum('cantidad');
                if ($cantidadYaDevuelta < $detalle->cantidad) {
                    $todosDevueltos = false;
                    break;
                }
            }

            if ($todosDevueltos) {
                $venta->update(['estado' => EstadoVenta::DEVUELTA->value]);
            }
        }
    }

    public function down(): void
    {
        // Revertir a completada
        Venta::where('estado', EstadoVenta::DEVUELTA->value)->update(['estado' => EstadoVenta::COMPLETADA->value]);
    }
};
