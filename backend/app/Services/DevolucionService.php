<?php

namespace App\Services;

use App\Enums\ClasificacionGasto;
use App\Enums\EstadoCaja;
use App\Enums\EstadoPieza;
use App\Enums\EstadoVenta;
use App\Enums\SubtipoMovimiento;
use App\Enums\TipoMovimientoFin;
use App\Exceptions\VentaException;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\DetalleDevolucion;
use App\Models\DetalleVenta;
use App\Models\Devolucion;
use App\Models\MovimientoFinanciero;
use App\Models\PiezaUnica;
use App\Models\VarianteProducto;
use App\Models\Venta;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DevolucionService
{
    /**
     * Relaciones completas para cargar una devolución.
     */
    public const RELACIONES_COMPLETAS = [
        'venta',
        'usuario',
        'caja',
        'detalles.detalleVenta.variante.producto',
        'detalles.detalleVenta.pieza.producto',
    ];

    /**
     * Registra una devolución total o parcial de una venta.
     *
     * @throws VentaException
     */
    public function registrarDevolucion(Venta $venta, array $datos, int $idUsuario): Devolucion
    {
        return DB::transaction(function () use ($venta, $datos, $idUsuario) {
            $venta = Venta::where('id_venta', $venta->id_venta)->lockForUpdate()->first();

            if (! $venta) {
                throw new VentaException('La venta seleccionada no existe.');
            }

            if ($venta->estado === EstadoVenta::ANULADA) {
                throw new VentaException('No se puede realizar una devolución sobre una venta anulada.');
            }

            if ($venta->estado !== EstadoVenta::COMPLETADA) {
                throw new VentaException("No se puede realizar una devolución en una venta con estado {$venta->estado->value}.");
            }

            // La devolución solo se puede realizar el mismo día de la venta
            if ($venta->fecha_hora->toDateString() !== now()->toDateString()) {
                throw new VentaException('No se puede registrar la devolución: las devoluciones de prendas solo están permitidas el mismo día en que se realizó la venta.');
            }

            $venta->loadMissing(['metodoPago', 'pagos.metodoPago']);
            $pagos = $venta->pagos;

            if ($pagos->isNotEmpty()) {
                $efectivoPagosCents = 0;
                foreach ($pagos as $pago) {
                    if (str_contains(strtolower((string) ($pago->metodoPago?->nombre ?? '')), 'efectivo')) {
                        $efectivoPagosCents += (int) round((float) $pago->monto * 100);
                    }
                }
                $esEfectivo = $efectivoPagosCents > 0;
            } else {
                $esEfectivo = str_contains(strtolower($venta->metodoPago?->nombre ?? ''), 'efectivo');
            }

            $caja = Caja::where('estado', EstadoCaja::ABIERTA)->sharedLock()->first();
            if ($esEfectivo && ! $caja) {
                throw new VentaException('No se puede registrar la devolución en efectivo: no hay ninguna caja abierta en el sistema actualmente.');
            }

            // Crear el registro base de devolución
            $devolucion = Devolucion::create([
                'id_venta' => $venta->id_venta,
                'id_usuario' => $idUsuario,
                'id_caja' => $caja?->id_caja,
                'monto_reembolso' => 0.00,
                'motivo' => $datos['motivo'],
                'fecha_devolucion' => now(),
                'creado_en' => now(),
            ]);

            $montoReembolsoTotalCents = 0;

            foreach ($datos['detalles'] as $item) {
                $idDetalleV = $item['id_detalle_v'];
                $cantidadADevolver = (int) $item['cantidad'];

                if ($cantidadADevolver <= 0) {
                    throw new VentaException('La cantidad a devolver debe ser mayor a cero.');
                }

                $detalleVenta = DetalleVenta::where('id_detalle_v', $idDetalleV)
                    ->where('id_venta', $venta->id_venta)
                    ->lockForUpdate()
                    ->first();

                if (! $detalleVenta) {
                    throw new VentaException("El detalle de venta con ID {$idDetalleV} no pertenece a esta venta.");
                }

                if ($detalleVenta->anulado) {
                    throw new VentaException("El detalle de venta con ID {$idDetalleV} ya se encuentra anulado/revertido.");
                }

                // Calcular cantidad ya devuelta
                $cantidadYaDevuelta = DetalleDevolucion::where('id_detalle_v', $idDetalleV)
                    ->sum('cantidad');

                $cantidadDisponible = $detalleVenta->cantidad - $cantidadYaDevuelta;

                if ($cantidadADevolver > $cantidadDisponible) {
                    throw new VentaException("No se puede devolver {$cantidadADevolver} unidades del detalle ID {$idDetalleV}. Solo quedan {$cantidadDisponible} disponibles.");
                }

                // El monto a devolver se calcula en centavos enteros de forma no-editable server-side.
                // Si la venta original tuvo descuento, se prorratea para no reembolsar más de lo pagado.
                $subtotalCents = (int) round((float) $venta->subtotal * 100);
                $descuentoCents = (int) round((float) $venta->descuento * 100);
                $precioUnitCents = (int) round((float) $detalleVenta->precio_unitario * 100);

                if ($subtotalCents > 0 && $descuentoCents > 0) {
                    $netoVentaCents = max(0, $subtotalCents - $descuentoCents);
                    $precioUnitarioEfectivoCents = intdiv(($precioUnitCents * $netoVentaCents) + intdiv($subtotalCents, 2), $subtotalCents);
                } else {
                    $precioUnitarioEfectivoCents = $precioUnitCents;
                }

                $montoDevueltoCents = $precioUnitarioEfectivoCents * $cantidadADevolver;
                $montoDevuelto = $montoDevueltoCents / 100;

                // Crear detalle de devolución
                DetalleDevolucion::create([
                    'id_devolucion' => $devolucion->id_devolucion,
                    'id_detalle_v' => $detalleVenta->id_detalle_v,
                    'cantidad' => $cantidadADevolver,
                    'monto_devuelto' => $montoDevuelto,
                ]);

                // Restaurar inventario
                $this->restaurarInventario($detalleVenta, $cantidadADevolver);

                $montoReembolsoTotalCents += $montoDevueltoCents;
            }

            $montoReembolsoTotal = $montoReembolsoTotalCents / 100;

            // Actualizar monto total en la devolución
            $devolucion->update([
                'monto_reembolso' => $montoReembolsoTotal,
            ]);

            // Registrar movimiento financiero de egreso
            $this->registrarMovimientoEgreso($venta, $devolucion, $idUsuario, $montoReembolsoTotalCents, $datos['motivo']);

            // Verificar si todos los artículos de la venta han sido completamente devueltos
            $todosDevueltos = true;
            $venta->refresh(); // Recargar relaciones actualizadas
            foreach ($venta->detalles as $detalle) {
                $cantidadYaDevuelta = $detalle->devoluciones()->sum('cantidad');
                if ($cantidadYaDevuelta < $detalle->cantidad) {
                    $todosDevueltos = false;
                    break;
                }
            }

            if ($todosDevueltos) {
                $venta->update(['estado' => EstadoVenta::DEVUELTA->value]);
                Log::info("La venta ID {$venta->id_venta} ha sido marcada como DEVUELTA completamente.");
            }

            Log::info("Devolución registrada con éxito. Devolución ID: {$devolucion->id_devolucion}, Venta ID: {$venta->id_venta}, Reembolso: {$montoReembolsoTotal}");

            VentaService::invalidarCacheVentas();

            return $devolucion;
        });
    }

    /**
     * Devuelve el listado de devoluciones con filtros.
     */
    public function listar(array $filtros)
    {
        $query = Devolucion::with(['venta', 'usuario', 'caja']);

        if (! empty($filtros['id_venta'])) {
            $query->where('id_venta', (int) $filtros['id_venta']);
        }

        if (! empty($filtros['id_usuario'])) {
            $query->where('id_usuario', (int) $filtros['id_usuario']);
        }

        return $query->orderBy('fecha_devolucion', 'desc')->paginate($filtros['per_page'] ?? 15);
    }

    /**
     * Obtiene el detalle completo de una devolución.
     */
    public function obtenerDetalle(Devolucion $devolucion): Devolucion
    {
        return $devolucion->loadMissing(self::RELACIONES_COMPLETAS);
    }

    /**
     * Restaura el stock (variante) o disponibilidad (pieza única) de la devolución.
     */
    private function restaurarInventario(DetalleVenta $detalle, int $cantidadADevolver): void
    {
        if ($detalle->id_variante) {
            $variante = VarianteProducto::where('id_variante', $detalle->id_variante)
                ->lockForUpdate()
                ->first();

            if ($variante) {
                $variante->stock_actual += $cantidadADevolver;
                $variante->save();
            }

            return;
        }

        if ($detalle->id_pieza) {
            $pieza = PiezaUnica::where('id_pieza', $detalle->id_pieza)
                ->lockForUpdate()
                ->first();

            if ($pieza && $pieza->estado === EstadoPieza::VENDIDA) {
                $pieza->estado = EstadoPieza::DISPONIBLE;
                $pieza->save();
            }
        }
    }

    /**
     * Registra el movimiento financiero de egreso.
     *
     * Regla de pago mixto: cuando la venta tiene filas en `venta_pagos`, el reembolso se
     * prorratea en centavos enteros según la proporción original Efectivo/Digital: la parte
     * en efectivo descuenta de la caja abierta (`id_caja = $devolucion->id_caja`) y la parte
     * digital queda fuera de caja física (`id_caja = null`) para mantener el arqueo cuadrado.
     */
    private function registrarMovimientoEgreso(Venta $venta, Devolucion $devolucion, int $idUsuario, int $montoTotalCents, string $motivo): void
    {
        $categoriaFinanciera = $this->resolverCategoria(
            'Reversión / Devolución de Venta',
            TipoMovimientoFin::EGRESO->value,
            ClasificacionGasto::CORRIENTE->value
        );

        $venta->loadMissing('pagos.metodoPago');
        $pagos = $venta->pagos;

        if ($pagos->isNotEmpty() && $montoTotalCents > 0) {
            $efectivoPagosCents = 0;
            $digitalPagosCents = 0;

            foreach ($pagos as $pago) {
                $nombrePago = strtolower((string) ($pago->metodoPago?->nombre ?? ''));
                $cents = (int) round((float) $pago->monto * 100);
                if (str_contains($nombrePago, 'efectivo')) {
                    $efectivoPagosCents += $cents;
                } else {
                    $digitalPagosCents += $cents;
                }
            }

            if ($efectivoPagosCents > 0 && $digitalPagosCents > 0) {
                $sumaPagosCents = $efectivoPagosCents + $digitalPagosCents;
                $reembolsoEfectivoCents = intdiv(($montoTotalCents * $efectivoPagosCents) + intdiv($sumaPagosCents, 2), $sumaPagosCents);
                $reembolsoDigitalCents = max(0, $montoTotalCents - $reembolsoEfectivoCents);

                if ($reembolsoEfectivoCents > 0) {
                    MovimientoFinanciero::create([
                        'id_movimiento' => $categoriaFinanciera->id_movimiento,
                        'id_usuario' => $idUsuario,
                        'id_venta' => $venta->id_venta,
                        'id_caja' => $devolucion->id_caja,
                        'monto' => $reembolsoEfectivoCents / 100,
                        'subtipo' => SubtipoMovimiento::DevolucionVenta->value,
                        'descripcion' => "Devolución en Venta boleta Nro {$venta->numero_boleta} (Efectivo). Devolución ID {$devolucion->id_devolucion}. Motivo: {$motivo}",
                        'numero_comprobante' => (string) $venta->numero_boleta,
                        'fecha' => now(),
                    ]);
                }

                if ($reembolsoDigitalCents > 0) {
                    MovimientoFinanciero::create([
                        'id_movimiento' => $categoriaFinanciera->id_movimiento,
                        'id_usuario' => $idUsuario,
                        'id_venta' => $venta->id_venta,
                        'id_caja' => null,
                        'monto' => $reembolsoDigitalCents / 100,
                        'subtipo' => SubtipoMovimiento::DevolucionVenta->value,
                        'descripcion' => "Devolución en Venta boleta Nro {$venta->numero_boleta} (Digital/QR). Devolución ID {$devolucion->id_devolucion}. Motivo: {$motivo}",
                        'numero_comprobante' => (string) $venta->numero_boleta,
                        'fecha' => now(),
                    ]);
                }

                return;
            }

            if ($efectivoPagosCents === 0 && $digitalPagosCents > 0) {
                MovimientoFinanciero::create([
                    'id_movimiento' => $categoriaFinanciera->id_movimiento,
                    'id_usuario' => $idUsuario,
                    'id_venta' => $venta->id_venta,
                    'id_caja' => null,
                    'monto' => $montoTotalCents / 100,
                    'subtipo' => SubtipoMovimiento::DevolucionVenta->value,
                    'descripcion' => "Devolución en Venta boleta Nro {$venta->numero_boleta} (Digital/QR). Devolución ID {$devolucion->id_devolucion}. Motivo: {$motivo}",
                    'numero_comprobante' => (string) $venta->numero_boleta,
                    'fecha' => now(),
                ]);

                return;
            }
        }

        MovimientoFinanciero::create([
            'id_movimiento' => $categoriaFinanciera->id_movimiento,
            'id_usuario' => $idUsuario,
            'id_venta' => $venta->id_venta,
            'id_caja' => $devolucion->id_caja,
            'monto' => $montoTotalCents / 100,
            'subtipo' => SubtipoMovimiento::DevolucionVenta->value,
            'descripcion' => "Devolución en Venta boleta Nro {$venta->numero_boleta}. Devolución ID {$devolucion->id_devolucion}. Motivo: {$motivo}",
            'numero_comprobante' => (string) $venta->numero_boleta,
            'fecha' => now(),
        ]);
    }

    /**
     * Obtiene o crea una CategoriaFinanciero de forma atómica, sin race condition.
     */
    private function resolverCategoria(string $nombre, string $tipo, ?string $clasificacion = null): CategoriaFinanciero
    {
        DB::statement(
            'INSERT INTO categoria_financiero (nombre, tipo, clasificacion) VALUES (?, ?, ?) ON CONFLICT (nombre) DO NOTHING',
            [$nombre, $tipo, $clasificacion]
        );

        return CategoriaFinanciero::where('nombre', $nombre)->firstOrFail();
    }
}
