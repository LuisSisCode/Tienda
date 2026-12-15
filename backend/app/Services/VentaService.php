<?php

namespace App\Services;

use App\Enums\EstadoCaja;
use App\Enums\EstadoPieza;
use App\Enums\EstadoVenta;
use App\Enums\TipoMovimientoFin;
use App\Exceptions\VentaException;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\DetalleVenta;
use App\Models\MetodoPago;
use App\Models\MovimientoFinanciero;
use App\Models\Notificacion;
use App\Models\PiezaUnica;
use App\Models\VarianteProducto;
use App\Models\Venta;
use App\Models\VentaPago;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class VentaService
{
    public const CACHE_TTL_SECONDS = 600; // 10 minutos

    public const CACHE_VERSION_KEY = 'ventas:cache_version';

    /**
     * Relaciones estándar para cargar una venta completa.
     * Centralizado aquí para que el controlador nunca las repita.
     */
    public const RELACIONES_COMPLETAS = [
        'usuario',
        'metodoPago',
        'pagos.metodoPago',
        'caja',
        'detalles.variante.producto',
        'detalles.variante.tallaRelacion',
        'detalles.variante.colorRelacion',
        'detalles.pieza.producto',
        'detalles.pieza.tallaRelacion',
        'detalles.pieza.colorRelacion',
        'detalles.devoluciones',
    ];

    /**
     * Registra una nueva venta dentro de una transacción atómica.
     * Todos los precios se calculan estrictamente en el backend para
     * evitar manipulación de precios desde el cliente.
     *
     * @throws VentaException Cuando se viola una regla de negocio (esperado, 422).
     */
    public function registrarVenta(array $datos, int $idUsuario): Venta
    {
        return DB::transaction(function () use ($datos, $idUsuario) {
            $caja = Caja::where('estado', EstadoCaja::ABIERTA)->sharedLock()->first();
            if (! $caja) {
                throw new VentaException('No se puede registrar una venta: no hay ninguna caja abierta en el sistema actualmente.');
            }

            $pagosInput = ! empty($datos['pagos']) && is_array($datos['pagos']) ? $datos['pagos'] : null;

            if ($pagosInput !== null) {
                $metodosIds = array_unique(array_column($pagosInput, 'id_metodo_pago'));
                $metodosMap = MetodoPago::whereIn('id_metodo_p', $metodosIds)->get()->keyBy('id_metodo_p');
                foreach ($pagosInput as $p) {
                    if (! $metodosMap->has($p['id_metodo_pago'])) {
                        throw new VentaException('Uno de los métodos de pago especificados no es válido.');
                    }
                }
                // Usar el método de mayor monto como método principal de referencia en la cabecera
                $pagoPrincipal = collect($pagosInput)->sortByDesc('monto')->first();
                $idMetodoPrincipal = (int) $pagoPrincipal['id_metodo_pago'];
                $metodoPago = $metodosMap->get($idMetodoPrincipal);
            } else {
                $idMetodoPrincipal = (int) $datos['id_metodo_pago'];
                $metodoPago = MetodoPago::find($idMetodoPrincipal);
                if (! $metodoPago) {
                    throw new VentaException('El método de pago especificado no es válido.');
                }
            }

            $descuento = (float) ($datos['descuento'] ?? 0);
            if ($descuento < 0) {
                throw new VentaException('El descuento no puede ser un valor negativo.');
            }

            $clienteNombre = ! empty($datos['cliente_nombre']) ? mb_substr(trim((string) $datos['cliente_nombre']), 0, 150) : null;

            $venta = Venta::create([
                'id_usuario' => $idUsuario,
                'id_caja' => $caja->id_caja,
                'id_metodo_pago' => $idMetodoPrincipal,
                'cliente_nombre' => $clienteNombre,
                'fecha_hora' => now(),
                'subtotal' => 0.00,
                'descuento' => $descuento,
                'total' => 0.00,
                'estado' => EstadoVenta::COMPLETADA->value,
            ]);

            $subtotalVenta = 0.00;

            foreach ($datos['detalles'] as $index => $item) {
                $cantidad = (int) $item['cantidad'];
                if ($cantidad <= 0) {
                    throw new VentaException("La cantidad en la línea {$index} debe ser mayor a cero.");
                }

                if (! empty($item['id_variante'])) {
                    $subtotalVenta += $this->procesarLineaVariante($venta, $item, $index, $cantidad);
                } elseif (! empty($item['id_pieza'])) {
                    $subtotalVenta += $this->procesarLineaPieza($venta, $item, $index);
                } else {
                    throw new VentaException("La línea {$index} debe especificar una variante o una pieza única válida.");
                }
            }

            if ($descuento > $subtotalVenta) {
                throw new VentaException("El descuento solicitado ({$descuento}) supera el subtotal de la venta ({$subtotalVenta}).");
            }

            $totalVenta = round($subtotalVenta - $descuento, 2);

            if ($pagosInput !== null) {
                $sumCents = 0;
                $efectivoCents = 0;
                $pagosNormalizados = [];

                foreach ($pagosInput as $p) {
                    $montoPago = round((float) $p['monto'], 2);
                    $cents = (int) round($montoPago * 100);
                    if ($cents <= 0) {
                        throw new VentaException('Cada monto de pago debe ser mayor a cero.');
                    }
                    $sumCents += $cents;
                    $mObj = $metodosMap->get($p['id_metodo_pago']);
                    if ($mObj && str_contains(strtolower($mObj->nombre ?? ''), 'efectivo')) {
                        $efectivoCents += $cents;
                    }
                    $pagosNormalizados[] = [
                        'id_metodo_pago' => (int) $p['id_metodo_pago'],
                        'monto'          => $montoPago,
                    ];
                }

                $totalCents = (int) round($totalVenta * 100);
                if ($sumCents !== $totalCents) {
                    throw new VentaException(
                        sprintf(
                            'La suma de los pagos (Bs %.2f) debe coincidir exactamente con el total de la venta (Bs %.2f).',
                            $sumCents / 100,
                            $totalVenta
                        )
                    );
                }

                foreach ($pagosNormalizados as $pn) {
                    VentaPago::create([
                        'id_venta'       => $venta->id_venta,
                        'id_metodo_pago' => $pn['id_metodo_pago'],
                        'monto'          => $pn['monto'],
                        'creado_en'      => now(),
                    ]);
                }

                $montoEfectivo = round($efectivoCents / 100, 2);
                if ($montoEfectivo > 0) {
                    [$montoRecibido, $cambio] = $this->resolverMontoYCambio($datos, $montoEfectivo, $metodosMap->first(fn ($m) => str_contains(strtolower($m->nombre ?? ''), 'efectivo')));
                } else {
                    $montoRecibido = null;
                    $cambio = null;
                }
            } else {
                VentaPago::create([
                    'id_venta'       => $venta->id_venta,
                    'id_metodo_pago' => $idMetodoPrincipal,
                    'monto'          => $totalVenta,
                    'creado_en'      => now(),
                ]);
                [$montoRecibido, $cambio] = $this->resolverMontoYCambio($datos, $totalVenta, $metodoPago);
            }

            $venta->update([
                'subtotal' => round($subtotalVenta, 2),
                'total' => $totalVenta,
                'monto_recibido' => $montoRecibido,
                'cambio' => $cambio,
            ]);

            // Refresca para capturar el numero_boleta autogenerado por secuencia PostgreSQL
            $venta->refresh();

            $this->registrarMovimientoIngreso($venta, $idUsuario, $totalVenta);

            Log::info('Venta registrada exitosamente', [
                'venta_id' => $venta->id_venta,
                'numero_boleta' => $venta->numero_boleta,
                'id_usuario' => $idUsuario,
                'total' => $totalVenta,
            ]);

            self::invalidarCacheVentas();

            return $venta;
        });
    }

    /**
     * Obtiene una venta con todas sus relaciones para mostrar/imprimir.
     * Centraliza el acceso al modelo para que el controlador no toque Eloquent.
     */
    public function obtenerDetalle(Venta $venta): Venta
    {
        return $venta->loadMissing(self::RELACIONES_COMPLETAS);
    }

    /**
     * Genera el código de boleta usado para el barcode de impresión.
     */
    public function generarCodigoBoleta(Venta $venta): string
    {
        $numero = $venta->numero_boleta ?? $venta->id_venta;

        return 'V'.str_pad((string) $numero, 8, '0', STR_PAD_LEFT);
    }

    /**
     * Lista ventas aplicando filtros ya validados, con paginación acotada y caché versionada.
     *
     * @param array{
     *   buscar?: string, id_usuario?: int, id_metodo_pago?: int, estado?: string,
     *   fecha_desde?: string, fecha_hasta?: string, sort_by?: string,
     *   sort_dir?: string, page?: int, per_page?: int
     * } $filtros
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), 100));
        $page = max(1, (int) ($filtros['page'] ?? 1));

        // 1. Obtener la versión actual del namespace de ventas (por defecto 1)
        $version = rescue(
            fn () => (int) Cache::get(self::CACHE_VERSION_KEY, 1),
            1,
            report: false
        );

        // 2. Normalizar y generar hash determinístico de los filtros
        $filtrosClave = $filtros;
        unset($filtrosClave['page']);
        ksort($filtrosClave);
        $hashFiltros = md5(serialize($filtrosClave));

        $cacheKey = "ventas:list:v{$version}:page_{$page}:per_{$perPage}:filters_{$hashFiltros}";

        // 3. Consultar con caché o degradar a PostgreSQL directamente si el cache store no está disponible
        $resultado = rescue(
            function () use ($cacheKey, $filtros, $perPage) {
                $cached = Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($filtros, $perPage) {
                    return $this->ejecutarQueryListar($filtros, $perPage);
                });

                // Si PHP deserializó un objeto incompleto (__PHP_Incomplete_Class), purgar clave y consultar DB directo
                if (! ($cached instanceof LengthAwarePaginator) || is_a($cached, '__PHP_Incomplete_Class')) {
                    Cache::forget($cacheKey);

                    return $this->ejecutarQueryListar($filtros, $perPage);
                }

                return $cached;
            },
            fn () => $this->ejecutarQueryListar($filtros, $perPage),
            report: false
        );

        if (! ($resultado instanceof LengthAwarePaginator) || is_a($resultado, '__PHP_Incomplete_Class')) {
            return $this->ejecutarQueryListar($filtros, $perPage);
        }

        return $resultado;
    }

    /**
     * Construcción de la consulta con filtros y paginación directa en base de datos.
     */
    protected function ejecutarQueryListar(array $filtros, int $perPage): LengthAwarePaginator
    {
        $query = Venta::with(['usuario', 'metodoPago', 'pagos.metodoPago', 'caja', 'detalles.devoluciones']);

        if (! empty($filtros['buscar'])) {
            $termino = trim($filtros['buscar']);

            // Parsear número de boleta / ID si viene como número o con prefijos como 'V0000000437', '#000437', 'VENTA-437', 'BOL-437', etc.
            $numeroBoleta = null;
            if (ctype_digit($termino) || preg_match('/^#?(?:V|VENTA|BOL|TICKET)[-_]?\d+$/i', $termino)) {
                $digitsOnly = preg_replace('/\D/', '', $termino);
                if ($digitsOnly !== '') {
                    $cleanNum = ltrim($digitsOnly, '0');
                    if ($cleanNum !== '' && strlen($cleanNum) <= 9) {
                        $numeroBoleta = (int) $cleanNum;
                    }
                }
            }

            $query->where(function ($q) use ($termino, $numeroBoleta) {
                if ($numeroBoleta !== null && $numeroBoleta > 0) {
                    $q->where(function ($qb) use ($numeroBoleta) {
                        $qb->where('numero_boleta', $numeroBoleta)
                           ->orWhere('id_venta', $numeroBoleta);
                    });
                }

                $q->orWhere('cliente_nombre', 'ILIKE', "%{$termino}%")
                    ->orWhereHas('detalles', function ($qd) use ($termino) {
                    $qd->where(function ($qDetalle) use ($termino) {
                        $qDetalle->whereHas('variante', fn ($qv) => $qv->where('codigo_barra', 'ILIKE', "{$termino}%"))
                            ->orWhereHas('pieza', fn ($qp) => $qp->where('codigo_barra', 'ILIKE', "{$termino}%"));
                    });
                });
            });
        }

        if (! empty($filtros['id_usuario'])) {
            $query->where('id_usuario', (int) $filtros['id_usuario']);
        }

        if (! empty($filtros['id_caja'])) {
            $query->where('id_caja', (int) $filtros['id_caja']);
        }

        if (! empty($filtros['id_metodo_pago'])) {
            $query->where('id_metodo_pago', (int) $filtros['id_metodo_pago']);
        }

        if (! empty($filtros['estado'])) {
            if ($filtros['estado'] === 'devuelta') {
                $query->where(function ($q) {
                    $q->whereHas('devoluciones')
                        ->orWhere('estado', EstadoVenta::DEVUELTA->value);
                });
            } else {
                $estadoEnum = EstadoVenta::tryFrom($filtros['estado']);
                if ($estadoEnum) {
                    $query->where('estado', $estadoEnum->value);
                }
            }
        }

        if (! empty($filtros['fecha_desde'])) {
            // Comparación directa sobre timestamptz: permite index scan en PostgreSQL.
            $query->where('fecha_hora', '>=', $filtros['fecha_desde']);
        }

        if (! empty($filtros['fecha_hasta'])) {
            // Incluir todo el día final: hasta las 23:59:59.999999
            $query->where('fecha_hora', '<=', $filtros['fecha_hasta'].' 23:59:59');
        }

        $allowedSorts = ['fecha_hora', 'total', 'numero_boleta'];
        $sortBy = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'fecha_hora';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        return $query->orderBy($sortBy, $sortDir)->paginate($perPage);
    }

    /**
     * Invalida globalmente el namespace de caché de ventas en O(1) incrementando la versión.
     *
     * NOTA SOBRE CONCURRENCIA:
     * En Redis (producción), Cache::increment() es una operación atómica nativa (INCR).
     * En el driver 'file' (desarrollo/local), la operación lee y reescribe el archivo sin locks
     * atómicos a nivel de kernel, por lo que dos invalidaciones casi simultáneas podrían colapsar
     * en un solo incremento. Esto en el peor caso solo serviría una página de caché con unos milisegundos
     * de antigüedad adicional; no representa ningún riesgo de corrupción ni de integridad de datos.
     */
    public static function invalidarCacheVentas(): void
    {
        rescue(function () {
            if (! Cache::has(self::CACHE_VERSION_KEY)) {
                Cache::forever(self::CACHE_VERSION_KEY, 1);
            }
            Cache::increment(self::CACHE_VERSION_KEY);
        }, null, report: false);
    }

    /**
     * Procesa una línea de venta correspondiente a una variante de producto
     * (bloqueo pesimista, validaciones de stock/estado, descuento de stock).
     *
     * @throws VentaException
     */
    private function procesarLineaVariante(Venta $venta, array $item, int $index, int $cantidad): float
    {
        $variante = VarianteProducto::with(['producto', 'tallaRelacion', 'colorRelacion'])
            ->where('id_variante', $item['id_variante'])
            ->lockForUpdate()
            ->first();

        if (! $variante) {
            throw new VentaException("La variante de producto especificada en la línea {$index} no existe.");
        }

        if (! $variante->activo) {
            throw new VentaException("La variante con código de barras {$variante->codigo_barra} está inactiva.");
        }

        if (! $variante->producto || ! $variante->producto->activo) {
            throw new VentaException("El producto asociado a la variante {$variante->codigo_barra} está inactivo o no existe.");
        }

        if ($variante->stock_actual < $cantidad) {
            throw new VentaException("Stock insuficiente para la variante {$variante->codigo_barra}. Disponible: {$variante->stock_actual}, Solicitado: {$cantidad}.");
        }

        $precioUnitario = $variante->precio_venta !== null
            ? (float) $variante->precio_venta
            : (float) $variante->producto->precio_venta_base;

        if ($precioUnitario <= 0) {
            throw new VentaException("El precio del producto {$variante->producto->nombre_p} no puede ser menor o igual a cero.");
        }

        $variante->stock_actual -= $cantidad;
        $variante->save();

        $subtotalItem = $cantidad * $precioUnitario;

        DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $variante->id_variante,
            'cantidad' => $cantidad,
            'precio_unitario' => $precioUnitario,
            'subtotal' => $subtotalItem,
            'anulado' => false,
            'costo_unitario' => $variante->precio_compra ?? $variante->producto?->precio_compra,
        ]);

        return $subtotalItem;
    }

    /**
     * Procesa una línea de venta correspondiente a una pieza única
     * (bloqueo pesimista, validaciones de estado, cambio a VENDIDA).
     *
     * @throws VentaException
     */
    private function procesarLineaPieza(Venta $venta, array $item, int $index): float
    {
        $pieza = PiezaUnica::with('producto')
            ->where('id_pieza', $item['id_pieza'])
            ->lockForUpdate()
            ->first();

        if (! $pieza) {
            throw new VentaException("La pieza única especificada en la línea {$index} no existe.");
        }

        if ($pieza->estado !== EstadoPieza::DISPONIBLE) {
            throw new VentaException("La pieza única con código de barras {$pieza->codigo_barra} no está disponible (Estado: {$pieza->estado->value}).");
        }

        if (! $pieza->producto || ! $pieza->producto->activo) {
            throw new VentaException("El producto asociado a la pieza {$pieza->codigo_barra} está inactivo o no existe.");
        }

        $cantidad = (int) ($item['cantidad'] ?? 1);
        if ($cantidad !== 1) {
            throw new VentaException('La cantidad para piezas únicas debe ser exactamente 1.');
        }

        $precioUnitario = $pieza->precio_venta !== null
            ? (float) $pieza->precio_venta
            : (float) $pieza->producto->precio_venta_base;

        if ($precioUnitario <= 0) {
            throw new VentaException("El precio de la pieza {$pieza->codigo_barra} no puede ser menor o igual a cero.");
        }

        $pieza->estado = EstadoPieza::VENDIDA;
        $pieza->save();

        DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_pieza' => $pieza->id_pieza,
            'cantidad' => 1,
            'precio_unitario' => $precioUnitario,
            'subtotal' => $precioUnitario,
            'anulado' => false,
            'costo_unitario' => $pieza->precio_compra ?? $pieza->producto?->precio_compra,
        ]);

        return $precioUnitario;
    }

    /**
     * Valida coherencia entre monto_recibido y cambio, o calcula el cambio
     * automáticamente si solo se envió el monto recibido.
     * Si el método es Efectivo y no se envió monto, asigna pago exacto por defecto.
     *
     * @return array{0: ?float, 1: ?float} [montoRecibido, cambio]
     *
     * @throws VentaException
     */
    private function resolverMontoYCambio(array $datos, float $totalVenta, ?MetodoPago $metodoPago = null): array
    {
        $esEfectivo = $metodoPago && str_contains(strtolower($metodoPago->nombre ?? ''), 'efectivo');

        $montoRecibido = isset($datos['monto_recibido']) && $datos['monto_recibido'] !== null && $datos['monto_recibido'] !== ''
            ? (float) $datos['monto_recibido']
            : null;
        $cambio = isset($datos['cambio']) && $datos['cambio'] !== null && $datos['cambio'] !== ''
            ? (float) $datos['cambio']
            : null;

        if ($montoRecibido === null) {
            if ($esEfectivo) {
                // Pago exacto en efectivo por defecto: monto recibido igual al total y cambio cero
                return [$totalVenta, 0.00];
            }

            // Pago digital sin manejo de efectivo (tarjeta, QR, transferencia).
            return [null, null];
        }

        if ($montoRecibido < $totalVenta) {
            throw new VentaException(
                "El monto recibido ({$montoRecibido}) no puede ser menor al total de la venta ({$totalVenta})."
            );
        }

        $cambioCalculado = round($montoRecibido - $totalVenta, 2);

        if ($cambio !== null && abs($cambio - $cambioCalculado) > 0.01) {
            throw new VentaException(
                "El cambio proporcionado ({$cambio}) no coincide con el cambio calculado ({$cambioCalculado})."
            );
        }

        return [$montoRecibido, $cambioCalculado];
    }

    /**
     * Registra el movimiento financiero de ingreso asociado a la venta.
     */
    private function registrarMovimientoIngreso(Venta $venta, int $idUsuario, float $totalVenta): void
    {
        $categoriaFinanciera = $this->resolverCategoria(
            'Venta de Productos',
            TipoMovimientoFin::INGRESO->value
        );

        MovimientoFinanciero::create([
            'id_movimiento' => $categoriaFinanciera->id_movimiento,
            'id_usuario' => $idUsuario,
            'id_venta' => $venta->id_venta,
            'id_caja' => $venta->id_caja,
            'monto' => $totalVenta,
            'descripcion' => "Ingreso por venta registrada con boleta Nro {$venta->numero_boleta}",
            'numero_comprobante' => (string) $venta->numero_boleta,
            'fecha' => now(),
        ]);
    }

    /**
     * Obtiene o crea una CategoriaFinanciero de forma atómica, sin race condition.
     *
     * firstOrCreate() no es atómico en PostgreSQL cuando hay UNIQUE constraint en nombre:
     * dos transacciones concurrentes pueden intentar INSERT simultáneamente y una fallará.
     * La solución es un INSERT ... ON CONFLICT DO NOTHING + SELECT, que es atómico a nivel
     * de base de datos y no requiere un lock adicional.
     */
    private function resolverCategoria(string $nombre, string $tipo): CategoriaFinanciero
    {
        DB::statement(
            'INSERT INTO categoria_financiero (nombre, tipo) VALUES (?, ?) ON CONFLICT (nombre) DO NOTHING',
            [$nombre, $tipo]
        );

        return CategoriaFinanciero::where('nombre', $nombre)->firstOrFail();
    }
}

