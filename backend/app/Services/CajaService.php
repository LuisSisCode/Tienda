<?php

namespace App\Services;

use App\Enums\ClasificacionGasto;
use App\Enums\EstadoCaja;
use App\Enums\SubtipoMovimiento;
use App\Enums\TipoMovimientoFin;
use App\Exceptions\CajaCerradaException;
use App\Exceptions\CajaException;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\MovimientoFinanciero;
use App\Models\Usuario;
use App\Models\Venta;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CajaService
{
    /**
     * Resumen financiero consolidado de un turno de caja.
     */
    public function obtenerResumenCaja(?Caja $caja = null): array
    {
        if (! $caja) {
            $caja = Caja::with(['usuarioApertura', 'usuarioCierre'])
                ->where('estado', EstadoCaja::ABIERTA->value)
                ->first();
        } else {
            $caja->loadMissing(['usuarioApertura', 'usuarioCierre']);
        }

        if (! $caja) {
            return [
                'activa' => false,
                'caja' => null,
            ];
        }

        $fechaInicio = $caja->fecha_apertura;
        $fechaFin = $caja->fecha_cierre ?? now();

        // BAJO-3: agregación directa en BD en centavos enteros para máximo rendimiento (O(1) memoria, 1 query para ventas)
        $ventasPagosSub = DB::table('venta_pagos as vp')
            ->leftJoin('metodo_pago as mp', 'vp.id_metodo_pago', '=', 'mp.id_metodo_p')
            ->selectRaw("
                vp.id_venta,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) LIKE '%efectivo%' THEN ROUND(vp.monto * 100) ELSE 0 END), 0) as vp_efectivo_cents,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) LIKE '%transfer%' OR LOWER(COALESCE(mp.nombre, '')) LIKE '%qr%' THEN ROUND(vp.monto * 100) ELSE 0 END), 0) as vp_transfer_cents,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) LIKE '%tarjeta%' OR LOWER(COALESCE(mp.nombre, '')) LIKE '%crédit%' OR LOWER(COALESCE(mp.nombre, '')) LIKE '%debit%' THEN ROUND(vp.monto * 100) ELSE 0 END), 0) as vp_tarjeta_cents,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%efectivo%' AND LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%transfer%' AND LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%qr%' AND LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%tarjeta%' AND LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%crédit%' AND LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%debit%' THEN ROUND(vp.monto * 100) ELSE 0 END), 0) as vp_otros_cents
            ")
            ->groupBy('vp.id_venta');

        $ventasSummary = DB::table('ventas as v')
            ->leftJoin('metodo_pago as m', 'v.id_metodo_pago', '=', 'm.id_metodo_p')
            ->leftJoinSub($ventasPagosSub, 'vp_agg', 'vp_agg.id_venta', '=', 'v.id_venta')
            ->where('v.id_caja', $caja->id_caja)
            ->whereIn('v.estado', ['completada', 'devuelta'])
            ->selectRaw("
                COUNT(*) as cant_ventas_total,
                COALESCE(SUM(ROUND(v.total * 100)), 0) as total_ventas_cents,
                COALESCE(SUM(CASE WHEN vp_agg.id_venta IS NOT NULL THEN vp_agg.vp_efectivo_cents WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%efectivo%' THEN ROUND(v.total * 100) ELSE 0 END), 0) as ventas_efectivo_cents,
                COALESCE(SUM(CASE WHEN vp_agg.id_venta IS NOT NULL THEN vp_agg.vp_transfer_cents WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%transfer%' OR LOWER(COALESCE(m.nombre, '')) LIKE '%qr%' THEN ROUND(v.total * 100) ELSE 0 END), 0) as ventas_transfer_cents,
                COALESCE(SUM(CASE WHEN vp_agg.id_venta IS NOT NULL THEN vp_agg.vp_tarjeta_cents WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%tarjeta%' OR LOWER(COALESCE(m.nombre, '')) LIKE '%crédit%' OR LOWER(COALESCE(m.nombre, '')) LIKE '%debit%' THEN ROUND(v.total * 100) ELSE 0 END), 0) as ventas_tarjeta_cents,
                COALESCE(SUM(CASE WHEN vp_agg.id_venta IS NOT NULL THEN vp_agg.vp_otros_cents WHEN LOWER(COALESCE(m.nombre, '')) NOT LIKE '%efectivo%' AND LOWER(COALESCE(m.nombre, '')) NOT LIKE '%transfer%' AND LOWER(COALESCE(m.nombre, '')) NOT LIKE '%qr%' AND LOWER(COALESCE(m.nombre, '')) NOT LIKE '%tarjeta%' AND LOWER(COALESCE(m.nombre, '')) NOT LIKE '%crédit%' AND LOWER(COALESCE(m.nombre, '')) NOT LIKE '%debit%' THEN ROUND(v.total * 100) ELSE 0 END), 0) as ventas_otros_cents,
                COUNT(CASE WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%efectivo%' THEN 1 END) as cant_ventas_efectivo,
                COUNT(CASE WHEN LOWER(COALESCE(m.nombre, '')) NOT LIKE '%efectivo%' THEN 1 END) as cant_ventas_digital
            ")
            ->first();

        $totalVentasCents = (int) ($ventasSummary->total_ventas_cents ?? 0);
        $ventasEfectivoCents = (int) ($ventasSummary->ventas_efectivo_cents ?? 0);
        $ventasTransferCents = (int) ($ventasSummary->ventas_transfer_cents ?? 0);
        $ventasTarjetaCents = (int) ($ventasSummary->ventas_tarjeta_cents ?? 0);
        $ventasOtrosCents = (int) ($ventasSummary->ventas_otros_cents ?? 0);
        $cantVentasEfectivo = (int) ($ventasSummary->cant_ventas_efectivo ?? 0);
        $cantVentasDigital = (int) ($ventasSummary->cant_ventas_digital ?? 0);
        $cantVentasTotal = (int) ($ventasSummary->cant_ventas_total ?? 0);

        $totalVentas = $totalVentasCents / 100;
        $ventasEfectivo = $ventasEfectivoCents / 100;
        $ventasTransferencia = $ventasTransferCents / 100;
        $ventasTarjeta = $ventasTarjetaCents / 100;
        $ventasOtros = $ventasOtrosCents / 100;

        // 1 sola query agregada para alquileres (incluye pagos mixtos en alquiler_pagos sin duplicar garantía en efectivo)
        $alquileresPagosSub = DB::table('alquiler_pagos as ap')
            ->leftJoin('metodo_pago as mp', 'ap.id_metodo_p', '=', 'mp.id_metodo_p')
            ->selectRaw("
                ap.id_alquiler,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) LIKE '%efectivo%' THEN ROUND(ap.monto * 100) ELSE 0 END), 0) as ap_efectivo_cents,
                COALESCE(SUM(CASE WHEN LOWER(COALESCE(mp.nombre, '')) NOT LIKE '%efectivo%' THEN ROUND(ap.monto * 100) ELSE 0 END), 0) as ap_transfer_cents
            ")
            ->groupBy('ap.id_alquiler');

        $alquileresSummary = DB::table('alquileres as a')
            ->leftJoin('metodo_pago as m', 'a.id_metodo_p', '=', 'm.id_metodo_p')
            ->leftJoin('garantias_alquiler as g', 'a.id_garantia', '=', 'g.id_garantia')
            ->leftJoinSub($alquileresPagosSub, 'ap_agg', 'ap_agg.id_alquiler', '=', 'a.id_alquiler')
            ->where('a.id_caja', $caja->id_caja)
            ->selectRaw("
                COUNT(*) as cant_alquileres_total,
                COALESCE(SUM(ROUND(a.total_alquiler * 100)), 0) as total_alquiler_cents,
                COALESCE(SUM(
                    CASE
                        WHEN ap_agg.id_alquiler IS NOT NULL THEN
                            GREATEST(0, ap_agg.ap_efectivo_cents - (CASE WHEN LOWER(COALESCE(g.tipo, '')) = 'efectivo' THEN ROUND(COALESCE(g.monto, 0) * 100) ELSE 0 END))
                        WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%efectivo%' THEN ROUND(a.total_alquiler * 100)
                        ELSE 0
                    END
                ), 0) as alquileres_efectivo_cents,
                COALESCE(SUM(
                    CASE
                        WHEN ap_agg.id_alquiler IS NOT NULL THEN ap_agg.ap_transfer_cents
                        WHEN LOWER(COALESCE(m.nombre, '')) NOT LIKE '%efectivo%' THEN ROUND(a.total_alquiler * 100)
                        ELSE 0
                    END
                ), 0) as alquileres_transfer_cents,
                COUNT(CASE WHEN LOWER(COALESCE(m.nombre, '')) LIKE '%efectivo%' THEN 1 END) as cant_alquileres_efectivo,
                COUNT(CASE WHEN LOWER(COALESCE(m.nombre, '')) NOT LIKE '%efectivo%' THEN 1 END) as cant_alquileres_digital
            ")
            ->first();

        $totalAlquilerCents = (int) ($alquileresSummary->total_alquiler_cents ?? 0);
        $alquileresEfectivoCents = (int) ($alquileresSummary->alquileres_efectivo_cents ?? 0);
        $alquileresTransferCents = (int) ($alquileresSummary->alquileres_transfer_cents ?? 0);
        $cantAlquileresEfectivo = (int) ($alquileresSummary->cant_alquileres_efectivo ?? 0);
        $cantAlquileresDigital = (int) ($alquileresSummary->cant_alquileres_digital ?? 0);
        $cantAlquileresTotal = (int) ($alquileresSummary->cant_alquileres_total ?? 0);

        $totalAlquileres = $totalAlquilerCents / 100;
        $alquileresEfectivo = $alquileresEfectivoCents / 100;
        $alquileresTransferencia = $alquileresTransferCents / 100;

        $movimientos = MovimientoFinanciero::with(['categoria', 'usuario'])
            ->where('id_caja', $caja->id_caja)
            ->where('anulado', false)
            ->get();

        $entradasManualesCents = 0;
        $garantiasRecibidasCents = 0;
        $salidasManualesCents = 0;
        $garantiasDevueltasCents = 0;
        $entradasList = [];
        $salidasList = [];

        foreach ($movimientos as $m) {
            $tipoCat = $m->categoria?->tipo?->value;
            $subtipo = $m->subtipo;
            $catNom = $m->categoria?->nombre ?? '';
            $cents = (int) round((float) $m->monto * 100);
            $item = [
                'id' => $m->id_financiero,
                'monto' => (float) $m->monto,
                'descripcion' => $m->descripcion,
                'subtipo' => $m->subtipo,
                'categoria' => $catNom,
                'fecha' => $m->fecha?->toIso8601String(),
                'usuario' => $m->usuario?->nombre_completo,
                'id_alquiler' => $m->id_alquiler,
            ];

            if ($tipoCat === 'ingreso') {
                $esAlquilerBase = $m->id_alquiler !== null
                    && ($subtipo === null
                        ? $catNom === 'Alquiler de Prendas'
                        : false);

                $esVenta = $m->id_venta !== null;

                if (! $esVenta && ! $esAlquilerBase) {
                    $esGarantia = $subtipo === SubtipoMovimiento::GarantiaRecibida->value
                        || stripos($catNom, 'garant') !== false;

                    if ($esGarantia) {
                        $garantiasRecibidasCents += $cents;
                    } else {
                        $entradasManualesCents += $cents;
                    }
                    $entradasList[] = $item;
                }
            } elseif ($tipoCat === 'egreso') {
                $esGarantiaDev = $subtipo === SubtipoMovimiento::GarantiaDevuelta->value
                    || stripos($catNom, 'garant') !== false;

                // Anulación de venta: la venta ya quedó excluida de ventasSummary (whereIn('v.estado', ['completada', 'devuelta'])).
                // No debe sumarse a salidasManualesCents porque restaría el dinero dos veces en el arqueo físico esperado.
                $esAnulacionVenta = $subtipo === SubtipoMovimiento::AnulacionVenta->value
                    || ($m->id_venta !== null && (stripos($catNom, 'anulación') !== false || stripos($m->descripcion ?? '', 'anulación') !== false));

                if ($esGarantiaDev) {
                    $garantiasDevueltasCents += $cents;
                } elseif (! $esAnulacionVenta) {
                    $salidasManualesCents += $cents;
                }
                $salidasList[] = $item;
            }
        }

        $entradasManuales = $entradasManualesCents / 100;
        $garantiasRecibidas = $garantiasRecibidasCents / 100;
        $salidasManuales = $salidasManualesCents / 100;
        $garantiasDevueltas = $garantiasDevueltasCents / 100;
        $totalEntradasFisicas = ($entradasManualesCents + $garantiasRecibidasCents) / 100;
        $totalSalidasFisicas = ($salidasManualesCents + $garantiasDevueltasCents) / 100;

        $montoApertura = (float) $caja->monto_apertura;
        $montoEsperadoEfectivo = round($montoApertura + $ventasEfectivo + $alquileresEfectivo + $totalEntradasFisicas - $totalSalidasFisicas, 2);
        $totalGeneralTurno = round($montoApertura + $totalVentas + $totalAlquileres + $totalEntradasFisicas - $totalSalidasFisicas, 2);

        return [
            'activa' => $caja->estado === EstadoCaja::ABIERTA,
            'caja' => [
                'id_caja' => $caja->id_caja,
                'monto_apertura' => $montoApertura,
                'monto_cierre' => $caja->monto_cierre !== null ? (float) $caja->monto_cierre : null,
                'fecha_apertura' => $caja->fecha_apertura?->toIso8601String(),
                'fecha_cierre' => $caja->fecha_cierre?->toIso8601String(),
                'estado' => $caja->estado?->value,
                'observaciones' => $caja->observaciones,
                'usuario_apertura' => $caja->usuarioApertura ? [
                    'id' => $caja->usuarioApertura->id_usuario,
                    'nombre' => $caja->usuarioApertura->nombre_completo,
                ] : null,
                'usuario_cierre' => $caja->usuarioCierre ? [
                    'id' => $caja->usuarioCierre->id_usuario,
                    'nombre' => $caja->usuarioCierre->nombre_completo,
                ] : null,
            ],
            'resumen' => [
                'monto_apertura' => $montoApertura,
                'ventas_total' => round($totalVentas, 2),
                'ventas_efectivo' => round($ventasEfectivo, 2),
                'ventas_transferencia' => round($ventasTransferencia, 2),
                'ventas_tarjeta' => round($ventasTarjeta, 2),
                'ventas_otros' => round($ventasOtros, 2),
                'cantidad_ventas' => $cantVentasTotal,
                'cantidad_ventas_efectivo' => $cantVentasEfectivo,
                'cantidad_ventas_digital' => $cantVentasDigital,
                'alquileres_total' => round($totalAlquileres, 2),
                'alquileres_efectivo' => round($alquileresEfectivo, 2),
                'alquileres_transferencia' => round($alquileresTransferencia, 2),
                'cantidad_alquileres' => $cantAlquileresTotal,
                'cantidad_alquileres_efectivo' => $cantAlquileresEfectivo,
                'cantidad_alquileres_digital' => $cantAlquileresDigital,
                'entradas_manuales' => round($entradasManuales, 2),
                'garantias_recibidas' => round($garantiasRecibidas, 2),
                'salidas_manuales' => round($salidasManuales, 2),
                'garantias_devueltas' => round($garantiasDevueltas, 2),
                'entradas_efectivo' => round($totalEntradasFisicas, 2),
                'salidas_efectivo' => round($totalSalidasFisicas, 2),
                'monto_esperado_efectivo' => $montoEsperadoEfectivo,
                'total_general_turno' => $totalGeneralTurno,
            ],
            'movimientos' => [
                'entradas' => $entradasList,
                'salidas' => $salidasList,
            ],
        ];
    }

    /**
     * Registrar entrada o salida manual de efectivo vinculada al turno.
     */
    public function registrarMovimientoCaja(array $datos, int $idUsuario): MovimientoFinanciero
    {
        $tipo = $datos['tipo'] ?? 'entrada'; // 'entrada' | 'salida'
        $monto = (float) $datos['monto'];
        $concepto = trim($datos['concepto']);
        $numeroComprobante = isset($datos['numero_comprobante']) ? trim($datos['numero_comprobante']) : null;

        // M-4: usar enum en lugar de constante de namespace global
        $subtipo = ($tipo === 'salida') ? SubtipoMovimiento::RetiroManual->value : SubtipoMovimiento::IngresoManual->value;

        $nombreCategoria = ($tipo === 'salida') ? 'Retiro Manual de Caja' : 'Ingreso Manual de Caja';
        $tipoEnum = ($tipo === 'salida') ? TipoMovimientoFin::EGRESO->value : TipoMovimientoFin::INGRESO->value;
        $clasificacion = ($tipo === 'salida') ? ClasificacionGasto::CORRIENTE->value : null;

        $categoria = $this->resolverCategoria(
            $nombreCategoria,
            $tipoEnum,
            $clasificacion,
            "Categoría automática para {$nombreCategoria}"
        );

        $finanzasService = app(FinanzasService::class);

        return $finanzasService->registrarMovimiento([
            'id_movimiento' => $categoria->id_movimiento,
            'monto' => $monto,
            'descripcion' => $concepto,
            'numero_comprobante' => $numeroComprobante,
            'subtipo' => $subtipo,
        ], $idUsuario);
    }

    /**
     * Obtiene o crea una CategoriaFinanciero de forma atómica para evitar race conditions en concurrencia.
     */
    private function resolverCategoria(string $nombre, string $tipo, ?string $clasificacion = null, ?string $descripcion = null): CategoriaFinanciero
    {
        if (config('database.default') === 'pgsql') {
            DB::statement(
                'INSERT INTO categoria_financiero (nombre, tipo, clasificacion, descripcion) VALUES (?, ?, ?, ?) ON CONFLICT (nombre) DO NOTHING',
                [$nombre, $tipo, $clasificacion, $descripcion]
            );

            return CategoriaFinanciero::where('nombre', $nombre)->firstOrFail();
        }

        return CategoriaFinanciero::firstOrCreate(
            ['nombre' => $nombre],
            ['tipo' => $tipo, 'clasificacion' => $clasificacion, 'descripcion' => $descripcion]
        );
    }

    /**
     * @throws CajaException si ya hay una caja abierta
     */
    public function abrirCaja(float $montoApertura, int $idUsuario, ?string $observaciones = null): Caja
    {
        return DB::transaction(function () use ($montoApertura, $idUsuario, $observaciones) {
            try {
                // MEDIO-NEW-1: usar asignación directa en lugar de create() porque
                // 'estado' y 'fecha_apertura' no están en $fillable (correctamente).
                // create() silenciosamente ignoraría esos campos.
                $caja = new Caja;
                $caja->id_usuario_apertura = $idUsuario;
                $caja->monto_apertura = $montoApertura;
                $caja->fecha_apertura = now();
                $caja->estado = EstadoCaja::ABIERTA->value;
                $caja->observaciones = $observaciones ? trim($observaciones) : 'Apertura de caja inicial.';
                $caja->save();
            } catch (UniqueConstraintViolationException|QueryException $e) {
                throw new CajaException('Ya existe una caja abierta en el sistema. Debe cerrarla antes de abrir una nueva.');
            }

            AuditoriaService::registrarAccionEspecial(
                $idUsuario,
                'cajas',
                $caja->id_caja,
                'ABRIR_CAJA',
                null,
                ['monto_apertura' => $montoApertura, 'observaciones' => $observaciones]
            );

            Log::info("Caja #{$caja->id_caja} ABIERTA por usuario ID {$idUsuario} con monto {$montoApertura}");

            return $caja;
        });
    }

    /**
     * @throws CajaCerradaException si no hay caja abierta
     * @throws CajaException si la caja ya está cerrada
     */
    public function cerrarCaja(float $montoCierre, int $idUsuario, ?string $observaciones = null): Caja
    {
        return DB::transaction(function () use ($montoCierre, $idUsuario, $observaciones) {
            $caja = Caja::where('estado', EstadoCaja::ABIERTA->value)->lockForUpdate()->first();

            if (! $caja) {
                throw new CajaCerradaException('No hay ninguna caja abierta en el sistema para poder cerrarse.');
            }

            $usuario = Usuario::find($idUsuario);
            $esAdmin = $usuario && $usuario->esAdministrador();

            if ((int) $caja->id_usuario_apertura !== $idUsuario && ! $esAdmin) {
                throw new CajaException('No podés cerrar una caja aperturada por otro usuario. Solicitá al usuario responsable o a un administrador que la cierre.');
            }

            $now = now();
            $fechaCierre = ($caja->fecha_apertura && $caja->fecha_apertura->greaterThan($now))
                ? $caja->fecha_apertura
                : $now;

            // MEDIO-NEW-2: unificar en una única llamada — evita 6+ queries redundantes
            // durante el cierre. lockForUpdate() ya garantiza consistencia del snapshot.
            $resumen = $this->obtenerResumenCaja($caja);
            $montoEsperado = $resumen['resumen']['monto_esperado_efectivo'] ?? $caja->monto_apertura;
            $diferencia = round($montoCierre - $montoEsperado, 2);

            // Umbral de descuadre que requiere observaciones obligatorias
            $umbralCritico = (float) config('caja.umbral_diferencia_critica', 500.00);
            if (abs($diferencia) > $umbralCritico && (! $observaciones || mb_strlen(trim($observaciones)) < 10)) {
                throw new CajaException(
                    sprintf(
                        'El descuadre de Bs %.2f supera el umbral crítico de Bs %.2f. Debés agregar una justificación detallada en las observaciones (mínimo 10 caracteres) antes de cerrar.',
                        abs($diferencia),
                        $umbralCritico
                    )
                );
            }

            $obsLimpia = $observaciones ? trim($observaciones) : null;
            $datosAntes = $caja->only(['estado', 'monto_cierre', 'fecha_cierre', 'id_usuario_cierre']);

            $caja->forceFill([
                'id_usuario_cierre' => $idUsuario,
                'monto_cierre' => $montoCierre,
                'fecha_cierre' => $fechaCierre,
                'estado' => EstadoCaja::CERRADA->value,
                'observaciones' => $obsLimpia,
            ])->save();

            AuditoriaService::registrarAccionEspecial(
                $idUsuario,
                'cajas',
                $caja->id_caja,
                'CIERRE_CAJA',
                $datosAntes,
                [
                    'monto_cierre' => $montoCierre,
                    'monto_esperado' => $montoEsperado,
                    'diferencia' => $diferencia,
                    'fecha_cierre' => $fechaCierre->toIso8601String(),
                ]
            );

            // MEDIO-NEW-3: comparar centesimal en vez de float exacto (=== 0.00 es peligroso en PHP)
            if (abs($diferencia) >= 0.01) {
                Log::warning("Caja #{$caja->id_caja} CERRADA con descuadre financiero de {$diferencia} por usuario ID {$idUsuario}");
            } else {
                Log::info("Caja #{$caja->id_caja} CERRADA de forma exitosa y cuadre perfecto por usuario ID {$idUsuario}");
            }

            return $caja;
        });
    }
}
