<?php

namespace App\Services;

use App\Exceptions\FinanzasException;
use App\Models\MovimientoFinanciero;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Enums\TipoMovimientoFin;
use App\Enums\EstadoCaja;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class FinanzasService
{
    /**
     * @throws FinanzasException
     */
    public function registrarMovimiento(array $datos, int $idUsuario): MovimientoFinanciero
    {
        return DB::transaction(function () use ($datos, $idUsuario) {
            $categoria = CategoriaFinanciero::findOrFail($datos['id_movimiento']);
            $monto = (float) $datos['monto'];

            // M-5: guard defensivo para callers internos que no pasan por FormRequest
            if ($monto <= 0) {
                throw new FinanzasException('El monto del movimiento financiero debe ser un valor positivo mayor a cero.');
            }

            // Se busca y bloquea la caja activa (si existe) para serializar operaciones financieras.
            $caja = Caja::where('estado', EstadoCaja::ABIERTA->value)->lockForUpdate()->first();

            if (!$caja) {
                throw new FinanzasException('No se puede registrar el movimiento financiero: no hay ninguna caja abierta en el sistema actualmente.');
            }

            if ($categoria->tipo === TipoMovimientoFin::EGRESO) {
                $movimientosSesion = MovimientoFinanciero::with('categoria')
                    ->where('id_caja', $caja->id_caja)
                    ->get();

                // BAJO-NEW-1: acumular en centavos para evitar errores de punto flotante
                $ingresosCents = 0;
                $egresosCents  = 0;

                foreach ($movimientosSesion as $m) {
                    if ($m->categoria) {
                        $cents = (int) round((float) $m->monto * 100);
                        if ($m->categoria->tipo === TipoMovimientoFin::INGRESO) {
                            $ingresosCents += $cents;
                        } elseif ($m->categoria->tipo === TipoMovimientoFin::EGRESO) {
                            $egresosCents += $cents;
                        }
                    }
                }

                $aperturaCents = (int) round((float) $caja->monto_apertura * 100);
                $saldoActual   = round(($aperturaCents + $ingresosCents - $egresosCents) / 100, 2);

                if ($monto > $saldoActual) {
                    throw new FinanzasException(sprintf(
                        "Fondos insuficientes en efectivo en la caja activa para procesar este egreso.\n" .
                        "- Saldo disponible actual: %s\n" .
                        "- Monto del egreso solicitado: %s",
                        number_format($saldoActual, 2),
                        number_format($monto, 2)
                    ));
                }
            }

            $nroComprobante = !empty($datos['numero_comprobante'])
                ? trim($datos['numero_comprobante'])
                : 'MF-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));

            $movimiento = MovimientoFinanciero::create([
                'id_movimiento'      => $categoria->id_movimiento,
                'id_usuario'         => $idUsuario,
                'id_caja'            => $caja->id_caja,
                'monto'              => $monto,
                'descripcion'        => trim($datos['descripcion']),
                // ALTO-NEW-1: propagar subtipo para que quede guardado en BD
                'subtipo'            => $datos['subtipo'] ?? null,
                'numero_comprobante' => $nroComprobante,
                // BAJO-NEW-3: fecha siempre en servidor — no confiar en datos externos
                'fecha'              => now(),
            ]);

            Log::info("Movimiento Financiero #{$movimiento->id_financiero} ({$categoria->tipo->value}) registrado por usuario ID {$idUsuario}. Monto: {$monto}. Caja: #{$caja->id_caja}");

            AuditoriaService::registrarAccionEspecial(
                $idUsuario,
                'movimiento_financiero',
                $movimiento->id_financiero,
                'REGISTRAR_MOVIMIENTO',
                null,
                [
                    'tipo'               => $categoria->tipo?->value,
                    'categoria'          => $categoria->nombre,
                    'monto'              => $monto,
                    'id_caja'            => $caja->id_caja,
                    'descripcion'        => trim($datos['descripcion']),
                    'numero_comprobante' => $movimiento->numero_comprobante,
                ]
            );

            return $movimiento;
        });
    }
}