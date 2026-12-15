<?php

namespace App\Services;

use App\Exceptions\AlquilerException;
use App\Exceptions\CajaCerradaException;
use App\Models\Alquiler;
use App\Models\AlquilerPago;
use App\Models\DetalleAlquiler;
use App\Models\GarantiaAlquiler;
use App\Models\PiezaUnica;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\MovimientoFinanciero;
use App\Models\MetodoPago;
use App\Models\Cliente;
use App\Enums\EstadoAlquiler;
use App\Enums\EstadoPieza;
use App\Enums\TipoMovimientoFin;
use App\Enums\TipoGarantia;
use App\Enums\ClasificacionGasto;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;

class AlquilerService
{
    public const CACHE_KEY_VERSION = 'admin:alquileres:version';
    public const CACHE_TTL = 86400; // 24 horas

    /**
     * Invalida atómicamente la caché del módulo de alquileres.
     * Compatible con Redis, Memcached, File y Database.
     */
    public static function invalidarCache(): void
    {
        rescue(function () {
            if (! Cache::has(self::CACHE_KEY_VERSION)) {
                Cache::forever(self::CACHE_KEY_VERSION, 1);
            }
            Cache::increment(self::CACHE_KEY_VERSION);
        }, null, false);
    }

    /**
     * Relaciones completas requeridas para serializar y presentar alquileres.
     */
    public const RELACIONES_COMPLETAS = [
        'cliente',
        'usuario',
        'garantia',
        'metodoPago',
        'pagos.metodoPago',
        'caja',
        'detalles.pieza.producto.fotos',
        'detalles.pieza.fotos',
        'detalles.pieza.tallaRelacion',
        'detalles.pieza.colorRelacion',
    ];

    /**
     * Registra un nuevo contrato de alquiler.
     *
     * @throws CajaCerradaException si no hay caja abierta
     * @throws AlquilerException si alguna regla de negocio falla
     */
    public function registrarAlquiler(array $datos, int $idUsuario): Alquiler
    {
        return DB::transaction(function () use ($datos, $idUsuario) {
            // 1. Validar que exista una caja abierta (FOR SHARE para serializar con cerrarCaja)
            $caja = Caja::where('estado', 'abierta')->sharedLock()->first();
            if (!$caja) {
                throw new CajaCerradaException('No se puede registrar el alquiler: no hay ninguna caja abierta en el sistema actualmente.');
            }

            // 2. Validar cliente y método de pago
            $cliente = Cliente::find($datos['id_cliente']);
            if (!$cliente) {
                throw new AlquilerException('El cliente especificado no existe.');
            }

            $pagosInput = ! empty($datos['pagos']) && is_array($datos['pagos']) ? $datos['pagos'] : null;

            if ($pagosInput !== null) {
                $metodosIds = array_unique(array_column($pagosInput, 'id_metodo_p'));
                $metodosMap = MetodoPago::whereIn('id_metodo_p', $metodosIds)->get()->keyBy('id_metodo_p');
                foreach ($pagosInput as $p) {
                    if (! $metodosMap->has($p['id_metodo_p'])) {
                        throw new AlquilerException('Uno de los métodos de pago especificados no es válido.');
                    }
                }
                $pagoPrincipal = collect($pagosInput)->sortByDesc('monto')->first();
                $idMetodoPrincipal = (int) $pagoPrincipal['id_metodo_p'];
                $metodoPago = $metodosMap->get($idMetodoPrincipal);
            } else {
                $idMetodoPrincipal = (int) $datos['id_metodo_p'];
                $metodoPago = MetodoPago::find($idMetodoPrincipal);
                if (!$metodoPago) {
                    throw new AlquilerException('El método de pago especificado no es válido.');
                }
            }

            $fechaDevolucionEstimada = Carbon::parse($datos['fecha_devolucion_estimada']);
            if ($fechaDevolucionEstimada->isPast()) {
                throw new AlquilerException('La fecha de devolución estimada debe ser una fecha futura.');
            }

            // 3. Crear Garantía
            $garantiaDatos = $datos['garantia'];
            $tipoGarantiaEnum = is_string($garantiaDatos['tipo']) 
                ? TipoGarantia::tryFrom($garantiaDatos['tipo']) 
                : $garantiaDatos['tipo'];

            $montoGarantia = ($tipoGarantiaEnum === TipoGarantia::EFECTIVO) 
                ? (isset($garantiaDatos['monto']) ? (float) $garantiaDatos['monto'] : 0.00) 
                : 0.00;

            $garantia = GarantiaAlquiler::create([
                'tipo'     => $garantiaDatos['tipo'],
                'monto'    => $montoGarantia,
                'devuelto' => false,
                'detalle'  => $garantiaDatos['detalle'] ?? null,
            ]);

            $alquiler = Alquiler::create([
                'id_cliente'                => $cliente->id_cliente,
                'id_usuario'                => $idUsuario,
                'id_garantia'               => $garantia->id_garantia,
                'id_metodo_p'               => $idMetodoPrincipal,
                'id_caja'                   => $caja->id_caja,  // ← vinculamos a la caja activa
                'fecha_alquiler'            => now(),
                'fecha_devolucion_estimada' => $fechaDevolucionEstimada,
                'estado'                    => EstadoAlquiler::ACTIVO->value,
                'total_alquiler'            => 0.00,
            ]);

            $totalAlquiler = 0.00;

            // 4. Procesar piezas con bloqueo
            foreach ($datos['detalles'] as $index => $item) {
                $pieza = PiezaUnica::with('producto')
                    ->where('id_pieza', $item['id_pieza'])
                    ->lockForUpdate()
                    ->first();

                if (!$pieza) {
                    throw new AlquilerException("La pieza única especificada en la línea {$index} no existe.");
                }

                if ($pieza->estado !== EstadoPieza::DISPONIBLE) {
                    throw new AlquilerException("La prenda con código de barras {$pieza->codigo_barra} no está disponible (Estado: {$pieza->estado->value}).");
                }

                if (!$pieza->producto || !$pieza->producto->activo) {
                    throw new AlquilerException("El producto asociado a la pieza {$pieza->codigo_barra} está inactivo.");
                }

                if (!$pieza->producto->permite_alquiler) {
                    throw new AlquilerException("El producto {$pieza->producto->nombre_p} no permite alquiler.");
                }

                $precioAlquiler = $pieza->precio_alquiler !== null
                    ? (float) $pieza->precio_alquiler
                    : (float) $pieza->producto->precio_alquiler_base;

                if ($precioAlquiler <= 0) {
                    throw new AlquilerException("El precio de alquiler de la pieza {$pieza->codigo_barra} no puede ser menor o igual a cero.");
                }

                $pieza->estado = EstadoPieza::ALQUILADA;
                $pieza->save();

                $totalAlquiler += $precioAlquiler;

                DetalleAlquiler::create([
                    'id_alquiler'       => $alquiler->id_alquiler,
                    'id_pieza'          => $pieza->id_pieza,
                    'precio_alquiler'   => $precioAlquiler,
                    'condicion_entrega' => $item['condicion_entrega'] ?? 'Excelente',
                ]);
            }

            $montoRecibido = isset($datos['monto_recibido']) && $datos['monto_recibido'] !== null && $datos['monto_recibido'] !== ''
                ? (float) $datos['monto_recibido'] 
                : null;
            $cambio = null;

            $esGarantiaEfectivo = $garantia->tipo === TipoGarantia::EFECTIVO;
            $totalAPagar = round($totalAlquiler + ($esGarantiaEfectivo ? (float) $garantia->monto : 0.0), 2);
            $nombreMetodo = strtolower($metodoPago->nombre ?? '');
            $esMetodoEfectivo = str_contains($nombreMetodo, 'efectivo');

            if ($pagosInput !== null) {
                $sumCents = 0;
                $efectivoCents = 0;
                $pagosNormalizados = [];

                foreach ($pagosInput as $p) {
                    $montoPago = round((float) $p['monto'], 2);
                    $cents = (int) round($montoPago * 100);
                    if ($cents <= 0) {
                        throw new AlquilerException('Cada monto de pago debe ser mayor a cero.');
                    }
                    $sumCents += $cents;
                    $mObj = $metodosMap->get($p['id_metodo_p']);
                    if ($mObj && str_contains(strtolower($mObj->nombre ?? ''), 'efectivo')) {
                        $efectivoCents += $cents;
                    }
                    $pagosNormalizados[] = [
                        'id_metodo_p' => (int) $p['id_metodo_p'],
                        'monto'       => $montoPago,
                    ];
                }

                $totalAPagarCents = (int) round($totalAPagar * 100);
                if ($sumCents !== $totalAPagarCents) {
                    throw new AlquilerException(
                        sprintf(
                            'La suma de los pagos (Bs %.2f) debe coincidir exactamente con el total a pagar (Bs %.2f).',
                            $sumCents / 100,
                            $totalAPagar
                        )
                    );
                }

                if ($esGarantiaEfectivo && (float) $garantia->monto > 0) {
                    $garantiaEfectivoCents = (int) round((float) $garantia->monto * 100);
                    if ($efectivoCents < $garantiaEfectivoCents) {
                        throw new AlquilerException(
                            sprintf(
                                'Con garantía en efectivo (Bs %.2f), el monto pagado en efectivo debe ser al menos Bs %.2f.',
                                (float) $garantia->monto,
                                (float) $garantia->monto
                            )
                        );
                    }
                }

                foreach ($pagosNormalizados as $pn) {
                    AlquilerPago::create([
                        'id_alquiler' => $alquiler->id_alquiler,
                        'id_metodo_p' => $pn['id_metodo_p'],
                        'monto'       => $pn['monto'],
                        'creado_en'   => now(),
                    ]);
                }

                $montoEfectivo = round($efectivoCents / 100, 2);
                if ($montoRecibido !== null) {
                    if ($montoRecibido < $montoEfectivo) {
                        throw new AlquilerException("El efectivo recibido (Bs {$montoRecibido}) no puede ser menor al monto en efectivo (Bs {$montoEfectivo}).");
                    }
                    $cambio = round($montoRecibido - $montoEfectivo, 2);
                } elseif ($montoEfectivo > 0) {
                    $montoRecibido = $montoEfectivo;
                    $cambio = 0.00;
                }
            } else {
                AlquilerPago::create([
                    'id_alquiler' => $alquiler->id_alquiler,
                    'id_metodo_p' => $idMetodoPrincipal,
                    'monto'       => $totalAPagar,
                    'creado_en'   => now(),
                ]);

                if ($montoRecibido !== null) {
                    if ($montoRecibido < $totalAPagar) {
                        throw new AlquilerException("El monto recibido (Bs {$montoRecibido}) no puede ser menor al total a pagar (Bs {$totalAPagar}).");
                    }
                    $cambio = round($montoRecibido - $totalAPagar, 2);
                } elseif ($esMetodoEfectivo) {
                    // Pago exacto por defecto en efectivo (cubre alquiler + garantía en efectivo)
                    $montoRecibido = $totalAPagar;
                    $cambio = 0.00;
                }
            }

            $alquiler->update([
                'total_alquiler' => round($totalAlquiler, 2),
                'monto_recibido' => $montoRecibido,
                'cambio'         => $cambio,
            ]);

            // 5. Registrar Movimiento Financiero (Ingreso del alquiler con id_caja)
            $categoriaFinanciera = $this->resolverCategoria(
                'Alquiler de Prendas',
                TipoMovimientoFin::INGRESO->value
            );

            $codigoComprobante = $this->generarCodigoBoleta($alquiler);

            MovimientoFinanciero::create([
                'id_movimiento'      => $categoriaFinanciera->id_movimiento,
                'id_usuario'         => $idUsuario,
                'id_alquiler'        => $alquiler->id_alquiler,
                'id_caja'            => $caja->id_caja,
                'monto'              => $totalAlquiler,
                'descripcion'        => "Ingreso por alquiler de prendas contrato #{$alquiler->id_alquiler} - Cliente: {$cliente->nombre}",
                'numero_comprobante' => $codigoComprobante,
                'fecha'              => now(),
            ]);

            if ($esGarantiaEfectivo && $garantia->monto > 0) {
                $catGarantia = $this->resolverCategoria(
                    'Depósito de Garantía (Ingreso)',
                    TipoMovimientoFin::INGRESO->value
                );

                MovimientoFinanciero::create([
                    'id_movimiento'      => $catGarantia->id_movimiento,
                    'id_usuario'         => $idUsuario,
                    'id_alquiler'        => $alquiler->id_alquiler,
                    'id_caja'            => $caja->id_caja,
                    'monto'              => $garantia->monto,
                    'descripcion'        => "Depósito de garantía en efectivo para contrato de alquiler #{$alquiler->id_alquiler}",
                    'numero_comprobante' => $codigoComprobante,
                    'fecha'              => now(),
                ]);
            }

            Log::info("Alquiler contrato #{$alquiler->id_alquiler} registrado con éxito. Total: {$totalAlquiler}");

            self::invalidarCache();

            return $alquiler;
        });
    }

    /**
     * Aplica una multa a un alquiler.
     *
     * @throws CajaCerradaException si no hay caja abierta
     * @throws AlquilerException si alguna regla de negocio falla
     */
    public function aplicarMulta(Alquiler $alquiler, array $datos, int $idUsuario): Alquiler
    {
        return DB::transaction(function () use ($alquiler, $datos, $idUsuario) {
            // 1. Validar que exista una caja abierta (FOR SHARE para serializar con cerrarCaja)
            $caja = Caja::where('estado', 'abierta')->sharedLock()->first();
            if (!$caja) {
                throw new CajaCerradaException('No se puede aplicar la multa: no hay ninguna caja abierta en el sistema actualmente.');
            }

            $alquiler = Alquiler::with(['detalles', 'garantia', 'cliente'])
                ->lockForUpdate()
                ->find($alquiler->id_alquiler);

            if ($alquiler->estado === EstadoAlquiler::CANCELADO) {
                throw new AlquilerException('No se puede aplicar una multa a un contrato de alquiler cancelado.');
            }

            $tipo = $datos['tipo'];
            $monto = (float) $datos['monto'];
            $motivo = $datos['motivo'] ?? null;

            if ($monto <= 0) {
                throw new AlquilerException('El monto de la multa debe ser un valor positivo mayor a cero.');
            }

            // Salvaguarda: la multa individual no debe exceder 5 veces el valor del alquiler
            $maxMonto = (float) $alquiler->total_alquiler * 5.0;
            if ($monto > $maxMonto) {
                throw new AlquilerException("El monto de la multa (Bs {$monto}) excede el límite máximo permitido para este alquiler (Bs {$maxMonto}).");
            }

            $datosAntes = [
                'multa_retraso' => (float) $alquiler->multa_retraso,
                'multa_danio'   => (float) $alquiler->multa_danio,
            ];

            if ($tipo === 'retraso') {
                $alquiler->multa_retraso = (float) $alquiler->multa_retraso + $monto;
            } else {
                $alquiler->multa_danio = (float) $alquiler->multa_danio + $monto;
            }

            $alquiler->save();

            // Registrar Movimiento Financiero (Ingreso por multa con id_caja)
            $catMulta = $this->resolverCategoria(
                'Recargos / Multas de Alquiler',
                TipoMovimientoFin::INGRESO->value
            );

            MovimientoFinanciero::create([
                'id_movimiento'      => $catMulta->id_movimiento,
                'id_usuario'         => $idUsuario,
                'id_alquiler'        => $alquiler->id_alquiler,
                'id_caja'            => $caja->id_caja,
                'monto'              => $monto,
                'descripcion'        => "Ingreso por multa de {$tipo} aplicada al contrato #{$alquiler->id_alquiler}. Motivo: " . ($motivo ?? 'No especificado'),
                'numero_comprobante' => "ALQ-MULTA-{$alquiler->id_alquiler}",
                'fecha'              => now(),
            ]);

            // Auditoría
            \App\Models\Auditoria::create([
                'id_usuario'     => $idUsuario,
                'tabla_afectada' => 'alquileres',
                'id_registro'    => $alquiler->id_alquiler,
                'accion'         => 'APLICAR_MULTA',
                'datos_antes'    => $datosAntes,
                'datos_despues'  => [
                    'tipo_multa'          => $tipo,
                    'monto_aplicado'      => $monto,
                    'multa_retraso_total' => (float) $alquiler->multa_retraso,
                    'multa_danio_total'   => (float) $alquiler->multa_danio,
                    'motivo'              => $motivo,
                ],
            ]);

            Log::info("Multa de {$monto} por {$tipo} aplicada al alquiler #{$alquiler->id_alquiler}");

            self::invalidarCache();

            return $alquiler;
        });
    }

    /**
     * Procesa la devolución de un alquiler y cobra multas si aplica.
     *
     * @throws CajaCerradaException si no hay caja abierta
     * @throws AlquilerException si alguna regla de negocio falla
     */
    public function registrarDevolucion(Alquiler $alquiler, array $datos, int $idUsuario): Alquiler
    {
        return DB::transaction(function () use ($alquiler, $datos, $idUsuario) {
            $alquiler = Alquiler::with(['detalles', 'garantia', 'cliente'])
                ->lockForUpdate()
                ->find($alquiler->id_alquiler);

            if ($alquiler->estado === EstadoAlquiler::DEVUELTO) {
                throw new AlquilerException('Este contrato de alquiler ya ha sido devuelto anteriormente.');
            }

            if ($alquiler->estado === EstadoAlquiler::CANCELADO) {
                throw new AlquilerException('Este contrato de alquiler se encuentra cancelado.');
            }

            $caja = Caja::where('estado', 'abierta')->sharedLock()->first();
            if (!$caja) {
                throw new CajaCerradaException('No se puede registrar la devolución: no hay ninguna caja abierta en el sistema actualmente.');
            }

            $multaRetrasoInput = (float) ($datos['multa_retraso'] ?? 0);
            $multaDanioInput   = (float) ($datos['multa_danio'] ?? 0);
            $devuelveGarantia  = (bool) ($datos['devuelve_garantia'] ?? true);

            $multaRetrasoPrevia = (float) ($alquiler->multa_retraso ?? 0);
            $multaDanioPrevia   = (float) ($alquiler->multa_danio ?? 0);

            // Cálculo delta para evitar doble contabilización de multas ya registradas previamente
            $deltaRetraso = max(0.0, round($multaRetrasoInput - $multaRetrasoPrevia, 2));
            $deltaDanio   = max(0.0, round($multaDanioInput - $multaDanioPrevia, 2));
            $totalMultasNuevas = round($deltaRetraso + $deltaDanio, 2);

            $nuevoTotalRetraso = max($multaRetrasoPrevia, $multaRetrasoInput);
            $nuevoTotalDanio   = max($multaDanioPrevia, $multaDanioInput);

            $detallesInput = collect($datos['detalles'] ?? []);
            foreach ($alquiler->detalles as $detalle) {
                $itemInput = $detallesInput->firstWhere('id_pieza', $detalle->id_pieza);
                $condicionDevolucion = $itemInput['condicion_devolucion'] ?? 'Buen estado';

                $pieza = PiezaUnica::where('id_pieza', $detalle->id_pieza)->lockForUpdate()->first();
                if ($pieza) {
                    $pieza->estado = EstadoPieza::DISPONIBLE;
                    $pieza->save();
                }

                $detalle->update([
                    'condicion_devolucion' => $condicionDevolucion,
                ]);
            }

            $alquiler->update([
                'fecha_devolucion_real' => now(),
                'multa_retraso'         => $nuevoTotalRetraso,
                'multa_danio'           => $nuevoTotalDanio,
                'estado'                => EstadoAlquiler::DEVUELTO->value,
            ]);

            $codigoComprobante = $this->generarCodigoBoleta($alquiler);

            if ($alquiler->garantia) {
                $alquiler->garantia->update([
                    'devuelto' => $devuelveGarantia,
                ]);

                // Regla de pago mixto: la garantía en efectivo siempre entra y se devuelve en efectivo físico
                // usando la caja abierta del turno (exigida arriba), nunca como egreso digital.
                if ($devuelveGarantia && $alquiler->garantia->tipo === TipoGarantia::EFECTIVO && (float) $alquiler->garantia->monto > 0) {
                    $catGarantiaEgreso = $this->resolverCategoria(
                        'Devolución de Garantía (Egreso)',
                        TipoMovimientoFin::EGRESO->value,
                        ClasificacionGasto::CORRIENTE->value
                    );

                    MovimientoFinanciero::create([
                        'id_movimiento'      => $catGarantiaEgreso->id_movimiento,
                        'id_usuario'         => $idUsuario,
                        'id_alquiler'        => $alquiler->id_alquiler,
                        'id_caja'            => $caja->id_caja,
                        'monto'              => $alquiler->garantia->monto,
                        'descripcion'        => "Devolución de depósito de garantía en efectivo para contrato #{$alquiler->id_alquiler}",
                        'numero_comprobante' => $codigoComprobante,
                        'fecha'              => now(),
                    ]);
                }
            }

            if ($totalMultasNuevas > 0) {
                $catMulta = $this->resolverCategoria(
                    'Recargos / Multas de Alquiler',
                    TipoMovimientoFin::INGRESO->value
                );

                MovimientoFinanciero::create([
                    'id_movimiento'      => $catMulta->id_movimiento,
                    'id_usuario'         => $idUsuario,
                    'id_alquiler'        => $alquiler->id_alquiler,
                    'id_caja'            => $caja->id_caja,
                    'monto'              => $totalMultasNuevas,
                    'descripcion'        => "Ingreso por multas de alquiler contrato #{$alquiler->id_alquiler} retraso: {$deltaRetraso}, daños: {$deltaDanio}",
                    'numero_comprobante' => "ALQ-MULTA-{$alquiler->id_alquiler}",
                    'fecha'              => now(),
                ]);
            }

            Log::info("Devolución de alquiler contrato #{$alquiler->id_alquiler} procesada. Multas cobradas nuevas: {$totalMultasNuevas}");

            self::invalidarCache();

            return $alquiler;
        });
    }

    /**
     * Obtiene un alquiler con todas sus relaciones cargadas.
     */
    public function obtenerDetalle(Alquiler $alquiler): Alquiler
    {
        return $alquiler->loadMissing(self::RELACIONES_COMPLETAS);
    }

    /**
     * Genera el código de boleta para barcode o comprobantes.
     */
    public function generarCodigoBoleta(Alquiler $alquiler): string
    {
        return 'ALQ-' . str_pad((string) $alquiler->id_alquiler, 6, '0', STR_PAD_LEFT);
    }

    /**
     * Lista contratos de alquiler aplicando filtros validados, búsqueda multi-palabra y paginación en caché.
     *
     * @param array{
     *   id_cliente?: int, id_usuario?: int, estado?: string,
     *   buscar?: string, sort_by?: string, sort_dir?: string, per_page?: int
     * } $filtros
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $version = rescue(fn () => Cache::get(self::CACHE_KEY_VERSION, 1), 1, false);
        $filtrosHash = md5(serialize($filtros));
        $cacheKey = "admin:alquileres:list_meta:{$filtrosHash}:v{$version}";

        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), 100));

        $cachedData = rescue(function () use ($cacheKey, $filtros, $perPage) {
            return Cache::remember($cacheKey, self::CACHE_TTL, function () use ($filtros, $perPage) {
                $query = $this->construirQueryListar($filtros);
                $paginator = $query->paginate($perPage, ['id_alquiler']);

                return [
                    'ids'          => $paginator->pluck('id_alquiler')->all(),
                    'total'        => $paginator->total(),
                    'per_page'     => $paginator->perPage(),
                    'current_page' => $paginator->currentPage(),
                ];
            });
        }, null, false);

        if (! is_array($cachedData) || ! isset($cachedData['ids'], $cachedData['total'])) {
            return $this->construirQueryListar($filtros)
                ->with(self::RELACIONES_COMPLETAS)
                ->paginate($perPage);
        }

        $ids = $cachedData['ids'];
        $alquileres = empty($ids)
            ? collect()
            : Alquiler::with(self::RELACIONES_COMPLETAS)
                ->whereIn('id_alquiler', $ids)
                ->orderByRaw('array_position(?::int[], id_alquiler)', ['{' . implode(',', $ids) . '}'])
                ->get();

        return new \Illuminate\Pagination\LengthAwarePaginator(
            $alquileres,
            $cachedData['total'],
            $cachedData['per_page'],
            $cachedData['current_page'],
            ['path' => \Illuminate\Pagination\Paginator::resolveCurrentPath()]
        );
    }

    /**
     * Construye la consulta base para el listado de alquileres.
     */
    private function construirQueryListar(array $filtros): \Illuminate\Database\Eloquent\Builder
    {
        $query = Alquiler::query();

        if (! empty($filtros['id_cliente'])) {
            $query->where('id_cliente', (int) $filtros['id_cliente']);
        }

        if (! empty($filtros['id_usuario'])) {
            $query->where('id_usuario', (int) $filtros['id_usuario']);
        }

        if (! empty($filtros['estado'])) {
            $estadoFiltro = strtolower($filtros['estado']);
            if ($estadoFiltro === 'atrasado') {
                $query->where('estado', EstadoAlquiler::ACTIVO->value)
                      ->where('fecha_devolucion_estimada', '<', now());
            } else {
                $query->where('estado', $filtros['estado']);
            }
        }

        if (! empty($filtros['buscar'])) {
            $rawTerm = trim($filtros['buscar']);
            $words = array_values(array_filter(preg_split('/\s+/', strtolower($rawTerm))));

            // Extraer ID numérico si el término es un código de ticket/comprobante (ej. A0000000005, ALQ-5, #5, 00005, a0000000005)
            $idNumerico = null;
            if (ctype_digit($rawTerm) || preg_match('/^#?(?:A|ALQ|ALQUILER|CONTRATO|BOL)[-_]?\d+$/i', $rawTerm)) {
                $digitsOnly = preg_replace('/\D/', '', $rawTerm);
                if ($digitsOnly !== '') {
                    $cleanDigits = ltrim($digitsOnly, '0');
                    if ($cleanDigits !== '' && strlen($cleanDigits) <= 9) {
                        $idNumerico = (int) $cleanDigits;
                    }
                }
            }

            $query->where(function ($q) use ($words, $rawTerm, $idNumerico) {
                if ($idNumerico !== null && $idNumerico > 0) {
                    $q->where('id_alquiler', $idNumerico);
                }

                if (! empty($words)) {
                    $q->orWhere(function ($qw) use ($words) {
                        foreach ($words as $word) {
                            $escapedWord = addcslashes($word, '%_\\');
                            $qw->where(function ($subQ) use ($escapedWord) {
                                $subQ->whereHas('cliente', function ($qc) use ($escapedWord) {
                                    $qc->whereRaw('LOWER(nombre) LIKE ?', ["%{$escapedWord}%"])
                                       ->orWhereRaw('LOWER(cedula_i) LIKE ?', ["%{$escapedWord}%"])
                                       ->orWhereRaw('LOWER(telefono) LIKE ?', ["%{$escapedWord}%"]);
                                })
                                ->orWhereHas('detalles.pieza.producto', function ($qp) use ($escapedWord) {
                                    $qp->whereRaw('LOWER(nombre_p) LIKE ?', ["%{$escapedWord}%"])
                                       ->orWhereRaw('LOWER(codigo_barras) LIKE ?', ["%{$escapedWord}%"]);
                                })
                                ->orWhereHas('detalles.pieza', function ($qpi) use ($escapedWord) {
                                    $qpi->whereRaw('LOWER(codigo_barra) LIKE ?', ["%{$escapedWord}%"]);
                                });
                            });
                        }
                    });
                }

                $codeTerm = strtolower($rawTerm);
                $escapedCode = addcslashes($codeTerm, '%_\\');
                $q->orWhereHas('detalles.pieza', function ($qpi) use ($escapedCode) {
                    $qpi->whereRaw('LOWER(codigo_barra) LIKE ?', ["%{$escapedCode}%"]);
                });
            });
        }

        $allowedSorts = ['fecha_alquiler', 'total_alquiler', 'fecha_devolucion_estimada', 'id_alquiler', 'estado'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'fecha_alquiler';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        return $query->orderBy($sortBy, $sortDir);
    }

    /**
     * Obtiene o crea una CategoriaFinanciero de forma atómica en BD, sin race condition.
     */
    private function resolverCategoria(string $nombre, string $tipo, ?string $clasificacion = null): CategoriaFinanciero
    {
        if ($clasificacion !== null) {
            DB::statement(
                'INSERT INTO categoria_financiero (nombre, tipo, clasificacion) VALUES (?, ?, ?) ON CONFLICT (nombre) DO NOTHING',
                [$nombre, $tipo, $clasificacion]
            );
        } else {
            DB::statement(
                'INSERT INTO categoria_financiero (nombre, tipo) VALUES (?, ?) ON CONFLICT (nombre) DO NOTHING',
                [$nombre, $tipo]
            );
        }

        return CategoriaFinanciero::where('nombre', $nombre)->firstOrFail();
    }
}