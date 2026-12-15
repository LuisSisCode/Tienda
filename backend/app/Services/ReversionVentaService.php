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
use App\Models\DetalleVenta;
use App\Models\MovimientoFinanciero;
use App\Models\PiezaUnica;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Models\Venta;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ReversionVentaService
{
    /**
     * Revierte/anula una venta existente y restaura el stock.
     *
     * La autorización se valida en tres capas reales e independientes:
     * 1. Middleware check_permission:Ventas,puede_revertir en la ruta.
     * 2. $this->authorize('revert', $venta) en el controlador (VentaPolicy).
     * 3. Verificación explícita aquí mismo (ver abajo), para que este método
     *    sea seguro de invocar también desde fuera de HTTP (comando artisan,
     *    job programado, etc.) sin depender de que el llamador recuerde
     *    verificar el permiso.
     *
     * @throws VentaException
     */
    public function revertirVenta(Venta $venta, string $motivo, int $idUsuario): Venta
    {
        $usuario = Usuario::find($idUsuario);
        if (! $usuario || ! $usuario->hasPermission('Ventas', 'puede_revertir')) {
            throw new VentaException('No tiene permisos para revertir ventas.');
        }

        return DB::transaction(function () use ($venta, $motivo, $idUsuario) {
            $venta = Venta::where('id_venta', $venta->id_venta)->lockForUpdate()->first();

            if (! $venta) {
                throw new VentaException('La venta seleccionada no existe.');
            }

            if ($venta->estado === EstadoVenta::ANULADA) {
                throw new VentaException('La venta seleccionada ya se encuentra anulada.');
            }

            if ($venta->estado !== EstadoVenta::COMPLETADA) {
                $mensajeEstado = match ($venta->estado) {
                    EstadoVenta::DEVUELTA => 'La venta ya tiene una devolución registrada. Para anularla completamente, primero revierta la devolución o use el flujo de anulación total.',
                    default => "No se puede anular una venta en estado \"{$venta->estado->value}\".",
                };
                throw new VentaException($mensajeEstado);
            }

            $venta->loadMissing(['metodoPago', 'pagos.metodoPago']);

            $pagos = $venta->pagos;
            $tienePagosMixtos = $pagos->isNotEmpty();

            $efectivoPagosCents = 0;
            $digitalPagosCents = 0;
            $metodosDigitalesNombres = [];

            if ($tienePagosMixtos) {
                foreach ($pagos as $pago) {
                    $nombrePago = (string) ($pago->metodoPago?->nombre ?? '');
                    $cents = (int) round((float) $pago->monto * 100);
                    if (str_contains(strtolower($nombrePago), 'efectivo')) {
                        $efectivoPagosCents += $cents;
                    } else {
                        $digitalPagosCents += $cents;
                        if ($nombrePago !== '') {
                            $metodosDigitalesNombres[] = $nombrePago;
                        }
                    }
                }
                $esEfectivo = $efectivoPagosCents > 0;
            } else {
                $nombreMetodo = strtolower($venta->metodoPago?->nombre ?? '');
                $esEfectivo = str_contains($nombreMetodo, 'efectivo');
            }

            $caja = Caja::where('estado', EstadoCaja::ABIERTA)->sharedLock()->first();
            if ($esEfectivo && ! $caja) {
                throw new VentaException('No se puede revertir la venta en efectivo: no hay ninguna caja abierta en el sistema actualmente para registrar la salida de efectivo.');
            }

            $detalles = DetalleVenta::where('id_venta', $venta->id_venta)
                ->with('devoluciones')
                ->lockForUpdate()
                ->get();

            $totalYaDevueltoCents = 0;

            foreach ($detalles as $detalle) {
                if ($detalle->anulado) {
                    continue;
                }

                $cantDev = (int) $detalle->devoluciones->sum('cantidad');
                foreach ($detalle->devoluciones as $dev) {
                    $totalYaDevueltoCents += (int) round((float) $dev->monto_devuelto * 100);
                }

                $cantRestante = max(0, (int) $detalle->cantidad - $cantDev);

                if ($cantRestante > 0) {
                    $this->restaurarInventario($detalle, $cantRestante);
                }

                $detalle->update([
                    'anulado' => true,
                    'fecha_anulacion' => now(),
                    'id_usuario_anulacion' => $idUsuario,
                    'motivo_anulacion' => $motivo,
                ]);
            }

            $venta->update(['estado' => EstadoVenta::ANULADA->value]);

            $ventaTotalCents = (int) round((float) $venta->total * 100);
            $reembolsoTotalCents = max(0, $ventaTotalCents - $totalYaDevueltoCents);
            $montoReembolsoAnulacion = $reembolsoTotalCents / 100;

            if ($reembolsoTotalCents > 0) {
                if ($tienePagosMixtos && $efectivoPagosCents > 0 && $digitalPagosCents > 0) {
                    $sumaPagosCents = $efectivoPagosCents + $digitalPagosCents;
                    // Prorrateo entero con redondeo al centavo más cercano; el resto exacto va a la fracción digital
                    $reembolsoEfectivoCents = $sumaPagosCents > 0
                        ? intdiv(($reembolsoTotalCents * $efectivoPagosCents) + intdiv($sumaPagosCents, 2), $sumaPagosCents)
                        : 0;
                    $reembolsoDigitalCents = max(0, $reembolsoTotalCents - $reembolsoEfectivoCents);

                    if ($reembolsoEfectivoCents > 0) {
                        $this->registrarMovimientoEgreso(
                            $venta,
                            $reembolsoEfectivoCents / 100,
                            $caja?->id_caja,
                            $idUsuario,
                            $motivo,
                            'Efectivo'
                        );
                    }
                    if ($reembolsoDigitalCents > 0) {
                        $labelDigital = ! empty($metodosDigitalesNombres)
                            ? implode('+', array_unique($metodosDigitalesNombres))
                            : 'Digital/QR';
                        $this->registrarMovimientoEgreso(
                            $venta,
                            $reembolsoDigitalCents / 100,
                            null,
                            $idUsuario,
                            $motivo,
                            $labelDigital
                        );
                    }
                } else {
                    $idCajaEgreso = $esEfectivo ? $caja?->id_caja : null;
                    $this->registrarMovimientoEgreso($venta, $montoReembolsoAnulacion, $idCajaEgreso, $idUsuario, $motivo);
                }
            }

            Log::warning("Venta ID {$venta->id_venta} (Boleta #{$venta->numero_boleta}) ANULADA por el usuario ID {$idUsuario}. Monto devuelto: {$montoReembolsoAnulacion}");

            VentaService::invalidarCacheVentas();

            return $venta;
        });
    }

    /**
     * Restaura stock (variante) o disponibilidad (pieza única) de un detalle anulado.
     */
    private function restaurarInventario(DetalleVenta $detalle, int $cantidad): void
    {
        if ($detalle->id_variante) {
            $variante = VarianteProducto::where('id_variante', $detalle->id_variante)
                ->lockForUpdate()
                ->first();

            if ($variante) {
                $variante->stock_actual += $cantidad;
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
     * Registra el movimiento financiero de egreso (reembolso) por la reversión.
     */
    private function registrarMovimientoEgreso(Venta $venta, float $monto, ?int $idCaja, int $idUsuario, string $motivo, ?string $metodoOverride = null): void
    {
        $categoriaFinanciera = $this->resolverCategoria(
            'Reversión / Devolución de Venta',
            TipoMovimientoFin::EGRESO->value,
            ClasificacionGasto::CORRIENTE->value
        );

        $metodoNombre = $metodoOverride ?? ($venta->metodoPago?->nombre ?? 'Desconocido');

        MovimientoFinanciero::create([
            'id_movimiento' => $categoriaFinanciera->id_movimiento,
            'id_usuario' => $idUsuario,
            'id_venta' => $venta->id_venta,
            'id_caja' => $idCaja,
            'monto' => $monto,
            'subtipo' => SubtipoMovimiento::AnulacionVenta->value,
            'descripcion' => "Anulación de Venta boleta Nro {$venta->numero_boleta} ({$metodoNombre}). Motivo: {$motivo}",
            'numero_comprobante' => (string) $venta->numero_boleta,
            'fecha' => now(),
        ]);
    }

    /**
     * Obtiene o crea una CategoriaFinanciero de forma atómica, sin race condition.
     *
     * firstOrCreate() no es atómico en PostgreSQL con UNIQUE constraint en nombre:
     * en concurrencia dos transacciones pueden insertar simultáneamente y una fallará.
     * INSERT ... ON CONFLICT DO NOTHING + SELECT es atómico a nivel de base de datos.
     *
     * @param  string|null  $clasificacion  Valor del Enum ClasificacionGasto (solo para EGRESO).
     */
    private function resolverCategoria(
        string $nombre,
        string $tipo,
        ?string $clasificacion = null
    ): CategoriaFinanciero {
        $valores = [$nombre, $tipo];
        $columnas = 'nombre, tipo';
        $placeholders = '?, ?';

        if ($clasificacion !== null) {
            $columnas .= ', clasificacion';
            $placeholders .= ', ?';
            $valores[] = $clasificacion;
        }

        DB::statement(
            "INSERT INTO categoria_financiero ({$columnas}) VALUES ({$placeholders}) ON CONFLICT (nombre) DO NOTHING",
            $valores
        );

        return CategoriaFinanciero::where('nombre', $nombre)->firstOrFail();
    }
}
