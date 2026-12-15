<?php

namespace App\Services\Compras;

use App\Enums\EstadoPieza;
use App\Models\Color;
use App\Models\PiezaUnica;
use App\Models\Talla;
use App\Models\VarianteProducto;
use App\Services\BarcodeService;
use App\Services\CatalogoService;
use App\Services\ProductoService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ComprasService
{
    /**
     * Calcula el dinero acumulado disponible proveniente de cajas cerradas (no de prueba),
     * descontando las compras ya pagadas con dichos fondos.
     *
     * Regla anti-doble-conteo: se suma únicamente el efectivo neto generado en cada turno
     * cerrado (monto_cierre - monto_apertura) en centavos enteros, evitando contar más de
     * una vez el fondo fijo o el efectivo arrastrado del cierre de la caja anterior.
     */
    public function obtenerSaldoCajasCerradas(?int $excluirCompraId = null): array
    {
        $totalCerradasCents = (int) (DB::table('cajas')
            ->where('estado', 'cerrada')
            ->where('es_prueba', false)
            ->selectRaw('COALESCE(SUM(ROUND((monto_cierre - monto_apertura) * 100)), 0) as total')
            ->value('total') ?? 0);

        $comprasQuery = DB::table('movimiento_financiero')
            ->whereNotNull('id_compra')
            ->whereNull('id_caja')
            ->where('subtipo', 'compra_inventario')
            ->where('anulado', false);

        if ($excluirCompraId !== null) {
            $comprasQuery->where('id_compra', '!=', $excluirCompraId);
        }

        $totalGastadoCents = (int) ($comprasQuery
            ->selectRaw('COALESCE(SUM(ROUND(monto * 100)), 0) as total')
            ->value('total') ?? 0);

        $disponibleCents = $totalCerradasCents - $totalGastadoCents;

        return [
            'total_cajas_cerradas'   => round($totalCerradasCents / 100, 2),
            'total_gastado_compras'  => round($totalGastadoCents / 100, 2),
            'saldo_disponible'       => round(max(0, $disponibleCents) / 100, 2),
            'saldo_disponible_cents' => $disponibleCents,
        ];
    }

    /**
     * Listado paginado de compras con filtros.
     * La primera página sin filtros activos se sirve desde caché Redis (TTL 5 min).
     * Si Redis no está disponible, se ejecuta el query directamente sin error.
     */
    public function obtener(array $filtros): array
    {
        $pagina  = (int) ($filtros['page'] ?? 1);
        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), 100));

        // Solo cacheamos la primera página cuando no hay filtros de búsqueda/fecha/usuario/estado activos
        $sinFiltros = empty($filtros['buscar'])
            && empty($filtros['id_usuario'])
            && empty($filtros['fecha_desde'])
            && empty($filtros['fecha_hasta'])
            && empty($filtros['metodo_pago'])
            && (empty($filtros['estado']) || $filtros['estado'] === 'todas');

        if ($pagina === 1 && $sinFiltros) {
            $cacheKey = 'compras_lista_p1_pp' . $perPage . '_'
                . ($filtros['sort_by'] ?? 'creado_en') . '_'
                . ($filtros['sort_dir'] ?? 'desc');

            $defaultStore = config('cache.default', 'file');

            try {
                if ($defaultStore === 'redis') {
                    return Cache::store('redis')->tags(['compras'])->remember($cacheKey, 300, function () use ($filtros, $perPage) {
                        return $this->ejecutarQuery($filtros, $perPage);
                    });
                }

                return Cache::remember($cacheKey, 300, function () use ($filtros, $perPage) {
                    return $this->ejecutarQuery($filtros, $perPage);
                });
            } catch (\Throwable $e) {
                Log::warning('Cache no disponible para compras, ejecutando query directo.', ['error' => $e->getMessage()]);
            }
        }

        return $this->ejecutarQuery($filtros, $perPage);
    }

    /**
     * Ejecuta el query real de listado de compras.
     */
    private function ejecutarQuery(array $filtros, int $perPage): array
    {
        $query = DB::table('compras')
            ->join('usuarios', 'compras.id_usuario', '=', 'usuarios.id_usuario')
            ->select('compras.*', DB::raw("CONCAT(usuarios.nombre, ' ', usuarios.apellidos) as usuario_nombre"));

        if (!empty($filtros['buscar'])) {
            $buscar = strtolower(trim($filtros['buscar']));
            $query->where(function ($q) use ($buscar) {
                $q->whereRaw("LOWER(compras.notas) LIKE ?", ["%{$buscar}%"])
                  ->orWhereRaw("LOWER(compras.metodo_pago) LIKE ?", ["%{$buscar}%"]);
            });
        }

        if (!empty($filtros['id_usuario'])) {
            $query->where('compras.id_usuario', (int) $filtros['id_usuario']);
        }

        if (!empty($filtros['fecha_desde'])) {
            $query->where('compras.fecha_compra', '>=', $filtros['fecha_desde']);
        }

        if (!empty($filtros['fecha_hasta'])) {
            $query->where('compras.fecha_compra', '<=', $filtros['fecha_hasta'] . ' 23:59:59');
        }

        // MEJORA-1: filtro de metodo_pago (estaba en la validación pero nunca se aplicaba)
        if (!empty($filtros['metodo_pago'])) {
            $query->where('compras.metodo_pago', $filtros['metodo_pago']);
        }

        // Filtro de estado: completada, anulada o todas
        if (!empty($filtros['estado']) && in_array($filtros['estado'], ['completada', 'anulada'], true)) {
            $query->where('compras.estado', $filtros['estado']);
        }

        $allowedSorts = ['creado_en', 'id_compra', 'fecha_compra', 'monto_total'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'creado_en';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        $query->orderBy("compras.{$sortBy}", $sortDir)->orderBy("compras.id_compra", "desc");

        // CRIT-1 (2DA): reorder()->select() limpia las columnas de compras.* y el ORDER BY para evitar Grouping error en PostgreSQL
        // Totales de compras: solo se acumulan compras completadas (no anuladas)
        $queryTotales = (clone $query)->where('compras.estado', 'completada')->reorder()->select(
            DB::raw('COALESCE(SUM(compras.monto_total), 0) as total_monto'),
            DB::raw('COUNT(compras.id_compra) as cantidad_total'),
            DB::raw('COALESCE(AVG(compras.monto_total), 0) as promedio_monto')
        );
        $totales = $queryTotales->first();

        $paginator = $query->paginate($perPage);

        return [
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
            ],
            // HIGH-3: totales reales de TODOS los registros (no solo la página visible)
            'totales' => [
                'total_monto'    => round((float) ($totales->total_monto ?? 0), 2),
                'promedio_monto' => round((float) ($totales->promedio_monto ?? 0), 2),
                'cantidad_total' => (int) ($totales->cantidad_total ?? 0),
            ],
        ];
    }

    /**
     * Obtiene el detalle de una compra específica.
     * HIGH-2: recibe el modelo Eloquent ya resuelto por el controller (evita re-query y IDOR futuro).
     */
    public function obtenerDetalle(\App\Models\Compra $compra): array
    {
        // Cargar el nombre del usuario vía join (el modelo no tiene eager loading del nombre completo)
        $compraRow = DB::table('compras')
            ->join('usuarios', 'compras.id_usuario', '=', 'usuarios.id_usuario')
            ->leftJoin('usuarios as ua', 'compras.id_usuario_anulacion', '=', 'ua.id_usuario')
            ->select(
                'compras.*',
                DB::raw("CONCAT(usuarios.nombre, ' ', usuarios.apellidos) as usuario_nombre"),
                DB::raw("CONCAT(ua.nombre, ' ', ua.apellidos) as usuario_anulacion_nombre")
            )
            ->where('compras.id_compra', $compra->id_compra)
            ->first();

        $detalles = DB::table('detalle_compras')
            ->join('productos', 'detalle_compras.id_producto', '=', 'productos.id_producto')
            ->leftJoin('variantes_producto', 'detalle_compras.id_variante', '=', 'variantes_producto.id_variante')
            ->leftJoin('tallas as vt', 'variantes_producto.id_talla', '=', 'vt.id_talla')
            ->leftJoin('colores as vc', 'variantes_producto.id_color', '=', 'vc.id_color')
            ->leftJoin('piezas_unicas', 'detalle_compras.id_pieza', '=', 'piezas_unicas.id_pieza')
            ->leftJoin('tallas as pt', 'piezas_unicas.id_talla', '=', 'pt.id_talla')
            ->leftJoin('colores as pc', 'piezas_unicas.id_color', '=', 'pc.id_color')
            ->select(
                'detalle_compras.*',
                'productos.nombre_p as producto_nombre',
                'productos.tipo_manejo',
                'vt.valor as variante_talla',
                'vc.nombre as variante_color',
                'variantes_producto.codigo_barra as variante_codigo_barra',
                'piezas_unicas.codigo_barra as pieza_codigo_barra',
                'pt.valor as pieza_talla',
                'pc.nombre as pieza_color'
            )
            ->where('detalle_compras.id_compra', $compra->id_compra)
            ->get();

        return [
            'compra'   => $compraRow,
            'detalles' => $detalles,
        ];
    }

    /**
     * Registra una nueva compra y su movimiento contable.
     */
    public function registrar(array $payload, int $idUsuario): array
    {
        $resultado = DB::transaction(function () use ($payload, $idUsuario) {
            $fechaCompra = !empty($payload['fecha_compra'])
                ? Carbon::parse($payload['fecha_compra'])
                : now();

            // Si el cliente envió solo la fecha (longitud <= 10, ej. YYYY-MM-DD) y coincide con hoy, asignar la hora exacta actual
            if (!empty($payload['fecha_compra']) && strlen(trim((string)$payload['fecha_compra'])) <= 10 && $fechaCompra->isToday()) {
                $fechaCompra = now();
            }

            // LOW-3: usar Eloquent create() para respetar $fillable y el trait Auditable
            $compraModel = \App\Models\Compra::create([
                'id_usuario'   => $idUsuario,
                'fecha_compra' => $fechaCompra,
                'metodo_pago'  => $payload['metodo_pago'],
                'fuente_fondos'=> $payload['fuente_fondos'] ?? 'caja',
                'notas'        => $payload['notas'] ?? null,
                'monto_total'  => 0, // se recalcula al final
                'creado_en'    => now(),
            ]);
            $idCompra = $compraModel->id_compra;

            $montoTotal = 0;

            foreach ($payload['detalles'] as $linea) {
                $producto = DB::table('productos')->where('id_producto', $linea['id_producto'])->first();

                if (! $producto) {
                    // MED-2: usar CompraException para errores de dominio de compras
                    throw new \App\Exceptions\CompraException("El producto con id {$linea['id_producto']} no existe.");
                }

                if ($producto->tipo_manejo === 'stock') {
                    $cantidad = max(1, (int)($linea['cantidad'] ?? 1));
                    $precioCompraUnitario = (float)($linea['precio_compra_unitario'] ?? 0);
                    $subtotal = round($cantidad * $precioCompraUnitario, 2);

                    $idVariante = $linea['id_variante'] ?? null;

                    $idTalla = $linea['id_talla'] ?? null;
                    if (empty($idTalla) && !empty($linea['talla'])) {
                        $tallaStr = mb_substr(trim((string)$linea['talla']), 0, 20);
                        $tallaExistente = DB::table('tallas')
                            ->whereRaw('lower(trim(valor)) = ?', [strtolower($tallaStr)])
                            ->first();

                        if ($tallaExistente) {
                            $idTalla = $tallaExistente->id_talla;
                        } else {
                            $idTalla = DB::table('tallas')->insertGetId([
                                'tipo_talla' => 'General',
                                'valor'      => $tallaStr,
                                'creado_en'  => now(),
                            ], 'id_talla');
                        }
                    }

                    $idColor = $linea['id_color'] ?? null;
                    if (empty($idColor) && !empty($linea['color'])) {
                        $colorStr = mb_substr(trim((string)$linea['color']), 0, 50);
                        $colorExistente = DB::table('colores')
                            ->whereRaw('lower(trim(nombre)) = ?', [strtolower($colorStr)])
                            ->first();

                        if ($colorExistente) {
                            $idColor = $colorExistente->id_color;
                        } else {
                            $idColor = DB::table('colores')->insertGetId([
                                'nombre'     => $colorStr,
                                'codigo_hex' => '#000000',
                                'creado_en'  => now(),
                            ], 'id_color');
                            Cache::forget(\App\Http\Controllers\Admin\ColorController::CACHE_KEY);
                        }
                    }

                    // Si es variante nueva o no se pasó id_variante directamente
                    if (empty($idVariante)) {
                        // CRIT-2: lockForUpdate() para evitar race condition en búsqueda de variante existente
                        // cuando dos requests llegan simultáneamente (doble-clic)
                        $existenteQuery = DB::table('variantes_producto')
                            ->where('id_producto', $linea['id_producto'])
                            ->lockForUpdate();
                        if ($idTalla) $existenteQuery->where('id_talla', $idTalla); else $existenteQuery->whereNull('id_talla');
                        if ($idColor) $existenteQuery->where('id_color', $idColor); else $existenteQuery->whereNull('id_color');

                        $varObj = $existenteQuery->first();

                        if ($varObj) {
                            $idVariante = $varObj->id_variante;
                        } else {
                            // Autogenerar código de barras con retry ante colisiones de UNIQUE
                            $precioVentaVar = isset($linea['precio_venta']) && (float)$linea['precio_venta'] > 0
                                ? (float)$linea['precio_venta']
                                : ($producto->precio_venta_base ?? 0);

                            $maxIntentos = 5;
                            for ($intento = 1; $intento <= $maxIntentos; $intento++) {
                                $codBarra = BarcodeService::generarCodigoBarrasUnico();
                                try {
                                    // Creación vía Eloquent ORM: activa VarianteProductoObserver (invalidación de caché, catálogo y auditoría)
                                    $nuevaVariante = VarianteProducto::create([
                                        'id_producto'   => $linea['id_producto'],
                                        'id_talla'      => $idTalla,
                                        'id_color'      => $idColor,
                                        'codigo_barra'  => $codBarra,
                                        'stock_actual'  => 0,
                                        'precio_compra' => $precioCompraUnitario > 0 ? $precioCompraUnitario : ($producto->precio_compra ?? null),
                                        'precio_venta'  => $precioVentaVar,
                                        'activo'        => true,
                                    ]);
                                    $idVariante = $nuevaVariante->id_variante;
                                    break; // Inserción exitosa
                                } catch (\Illuminate\Database\QueryException $e) {
                                    $isUnique = $e->getCode() === '23505'
                                        || str_contains(strtolower($e->getMessage()), 'unique')
                                        || str_contains(strtolower($e->getMessage()), 'codigo_barra');
                                    if ($isUnique && $intento < $maxIntentos) {
                                        Log::warning("Colisión de código de barras en compra (variante nueva, intento {$intento}/{$maxIntentos}).");
                                        continue;
                                    }
                                    throw $e;
                                }
                            }
                        }
                    }

                    // MED-2 (2DA): usar Eloquent DetalleCompra::create() para disparar eventos del trait Auditable
                    \App\Models\DetalleCompra::create([
                        'id_compra'              => $idCompra,
                        'id_producto'            => $linea['id_producto'],
                        'id_variante'            => $idVariante,
                        'id_pieza'               => null,
                        'cantidad'               => $cantidad,
                        'precio_compra_unitario' => $precioCompraUnitario,
                        'subtotal'               => $subtotal,
                    ]);

                    // Actualizar stock y precio_compra EXCLUSIVAMENTE para la variante ingresada
                    $varianteModel = VarianteProducto::lockForUpdate()->find($idVariante);
                    if ($varianteModel) {
                        $varianteModel->stock_actual += $cantidad;
                        $varianteModel->activo = true; // Garantizar que la variante esté activa al comprar stock
                        if ($precioCompraUnitario > 0) {
                            $varianteModel->precio_compra = $precioCompraUnitario;
                        }
                        if ($idTalla) {
                            $varianteModel->id_talla = $idTalla;
                        }
                        if ($idColor) {
                            $varianteModel->id_color = $idColor;
                        }
                        $varianteModel->save();
                    }

                    // Sincronizar el precio de compra actual del producto si se ingresó un nuevo costo
                    if ($precioCompraUnitario > 0) {
                        DB::table('productos')
                            ->where('id_producto', $linea['id_producto'])
                            ->update([
                                'precio_compra'  => $precioCompraUnitario,
                                'actualizado_en' => now(),
                            ]);
                    }

                    // El precio de venta sí se actualiza de forma global para todo el stock en tienda
                    if (isset($linea['precio_venta']) && (float)$linea['precio_venta'] > 0) {
                        $nuevoPrecioVenta = (float)$linea['precio_venta'];

                        // Actualizar el precio de venta en TODAS las variantes existentes de este producto
                        DB::table('variantes_producto')
                            ->where('id_producto', $linea['id_producto'])
                            ->update(['precio_venta' => $nuevoPrecioVenta]);

                        DB::table('productos')
                            ->where('id_producto', $linea['id_producto'])
                            ->update([
                                'precio_venta_base' => $nuevoPrecioVenta,
                                'actualizado_en'    => now(),
                            ]);
                    }

                    $montoTotal += $subtotal;

                } else { // pieza_unica
                    foreach ($linea['piezas'] as $pieza) {
                        $codBarra = !empty($pieza['codigo_barra']) ? trim($pieza['codigo_barra']) : null;

                        if (empty($codBarra)) {
                            // Autogenerar con retry ante colisiones de UNIQUE
                            $maxIntentos = 5;
                            for ($intento = 1; $intento <= $maxIntentos; $intento++) {
                                $codBarra = BarcodeService::generarCodigoBarrasUnico();
                                $existe = DB::table('piezas_unicas')->where('codigo_barra', $codBarra)->exists()
                                    || DB::table('variantes_producto')->where('codigo_barra', $codBarra)->exists()
                                    || DB::table('productos')->where('codigo_barras', $codBarra)->exists();
                                if (! $existe) {
                                    break;
                                }
                                if ($intento === $maxIntentos) {
                                    throw new \RuntimeException('No se pudo generar un código de barras único para la pieza única tras varios intentos.');
                                }
                                Log::warning("Colisión de código de barras en compra (pieza única, intento {$intento}/{$maxIntentos}).");
                            }
                        }

                        $idTallaPieza = $pieza['id_talla'] ?? null;
                        if (empty($idTallaPieza) && !empty($pieza['talla'])) {
                            $tallaStr = mb_substr(trim((string)$pieza['talla']), 0, 20);
                            $tallaExistente = DB::table('tallas')
                                ->whereRaw('lower(trim(valor)) = ?', [strtolower($tallaStr)])
                                ->first();
                            if ($tallaExistente) {
                                $idTallaPieza = $tallaExistente->id_talla;
                            } else {
                                $idTallaPieza = DB::table('tallas')->insertGetId([
                                    'tipo_talla' => 'General',
                                    'valor'      => $tallaStr,
                                    'creado_en'  => now(),
                                ], 'id_talla');
                            }
                        }

                        $idColorPieza = $pieza['id_color'] ?? null;
                        if (empty($idColorPieza) && !empty($pieza['color'])) {
                            $colorStr = mb_substr(trim((string)$pieza['color']), 0, 50);
                            $colorExistente = DB::table('colores')
                                ->whereRaw('lower(trim(nombre)) = ?', [strtolower($colorStr)])
                                ->first();
                            if ($colorExistente) {
                                $idColorPieza = $colorExistente->id_color;
                            } else {
                                $idColorPieza = DB::table('colores')->insertGetId([
                                    'nombre'     => $colorStr,
                                    'codigo_hex' => '#000000',
                                    'creado_en'  => now(),
                                ], 'id_color');
                                Cache::forget(\App\Http\Controllers\Admin\ColorController::CACHE_KEY);
                            }
                        }

                        $precioCompraPieza = (float) ($pieza['precio_compra_unitario'] ?? 0);
                        $piezaModel = PiezaUnica::create([
                            'id_producto'   => $linea['id_producto'],
                            'codigo_barra'  => $codBarra,
                            'estado'        => EstadoPieza::DISPONIBLE,
                            'id_talla'      => $idTallaPieza,
                            'id_color'      => $idColorPieza,
                            'precio_compra' => $precioCompraPieza > 0 ? $precioCompraPieza : null,
                            'fecha_ingreso' => now(),
                        ]);
                        $idPieza = $piezaModel->id_pieza;

                        if ($precioCompraPieza > 0) {
                            DB::table('productos')
                                ->where('id_producto', $linea['id_producto'])
                                ->update([
                                    'precio_compra'  => $precioCompraPieza,
                                    'actualizado_en' => now(),
                                ]);
                        }

                        // MED-2 (2DA): usar Eloquent DetalleCompra::create() para registrar en auditoría
                        \App\Models\DetalleCompra::create([
                            'id_compra'              => $idCompra,
                            'id_producto'            => $linea['id_producto'],
                            'id_variante'            => null,
                            'id_pieza'               => $idPieza,
                            'cantidad'               => 1,
                            'precio_compra_unitario' => $pieza['precio_compra_unitario'],
                            'subtotal'               => $pieza['precio_compra_unitario'],
                        ]);

                        $montoTotal += $pieza['precio_compra_unitario'];
                    }

                    // Actualizar precio de venta base de la pieza única en productos y piezas disponibles existentes
                    if (isset($linea['precio_venta']) && (float)$linea['precio_venta'] > 0) {
                        $nuevoPrecioVenta = (float)$linea['precio_venta'];
                        DB::table('piezas_unicas')
                            ->where('id_producto', $linea['id_producto'])
                            ->where('estado', 'disponible')
                            ->update(['precio_venta' => $nuevoPrecioVenta]);

                        DB::table('productos')
                            ->where('id_producto', $linea['id_producto'])
                            ->update([
                                'precio_venta_base' => $nuevoPrecioVenta,
                                'actualizado_en'    => now(),
                            ]);
                    }
                }
            }

            $montoTotal = round((float)$montoTotal, 2);
            DB::table('compras')->where('id_compra', $idCompra)->update(['monto_total' => $montoTotal]);

            $idCategoriaCompra = DB::table('categoria_financiero')
                ->where('nombre', 'Compra de Inventario')
                ->value('id_movimiento');

            if ($idCategoriaCompra === null) {
                throw new \RuntimeException('Falta la categoría financiera "Compra de Inventario" en categoria_financiero.');
            }

            // Si la fuente de fondos es 'caja', los fondos provienen del dinero acumulado
            // de cajas cerradas (sin descontar de la caja actualmente abierta en turno).
            // Si la dueña pagó con dinero propio o es crédito del proveedor, el movimiento
            // se registra igualmente para auditoría, pero NO afecta el saldo de cajas cerradas.
            $fuente = $payload['fuente_fondos'] ?? 'caja';
            $idCaja = null;

            if ($fuente === 'caja') {
                // Bloquear cajas cerradas durante la transacción para evitar gasto concurrente
                DB::table('cajas')
                    ->where('estado', 'cerrada')
                    ->where('es_prueba', false)
                    ->lockForUpdate()
                    ->get(['id_caja']);

                $saldoInfo = $this->obtenerSaldoCajasCerradas();
                $montoTotalCents = (int) round($montoTotal * 100);

                if ($montoTotalCents > $saldoInfo['saldo_disponible_cents']) {
                    throw new \App\Exceptions\CompraException(
                        sprintf(
                            'Fondos insuficientes en cajas cerradas. Disponible acumulado de cierres de caja: Bs %.2f, monto de la compra: Bs %.2f.',
                            $saldoInfo['saldo_disponible'],
                            $montoTotal
                        )
                    );
                }
            }

            // Etiqueta de subtipo para reportes
            $subtipoMap = [
                'caja'              => 'compra_inventario',
                'capital_propio'    => 'compra_capital_propio',
                'credito_proveedor' => 'compra_credito_proveedor',
            ];

            DB::table('movimiento_financiero')->insert([
                'id_movimiento'      => $idCategoriaCompra,
                'id_usuario'         => $idUsuario,
                'id_venta'           => null,
                'id_alquiler'        => null,
                'id_compra'          => $idCompra,
                'id_caja'            => $idCaja,  // null si capital_propio o credito_proveedor
                'monto'              => $montoTotal,
                'descripcion'        => "Compra #{$idCompra} ({$fuente})",
                'subtipo'            => $subtipoMap[$fuente] ?? 'compra_inventario',
                'numero_comprobante' => null,
                'fecha'              => $fechaCompra,
                'anulado'            => false,
            ]);

            return [
                'id_compra'   => $idCompra,
                'monto_total' => $montoTotal,
            ];
        });

        self::invalidarCacheCompras();

        return $resultado;
    }

    /**
     * Anula/revierte una compra existente, restituyendo stock y desvinculando el egreso de caja.
     *
     * @throws \App\Exceptions\CompraException
     */
    public function anular(\App\Models\Compra $compra, string $motivo, int $idAdmin): \App\Models\Compra
    {
        return DB::transaction(function () use ($compra, $motivo, $idAdmin) {
            $compra = \App\Models\Compra::where('id_compra', $compra->id_compra)
                ->lockForUpdate()
                ->first();

            if (! $compra) {
                throw new \App\Exceptions\CompraException('La compra seleccionada no existe.');
            }

            if ($compra->estado === 'anulada') {
                throw new \App\Exceptions\CompraException('La compra seleccionada ya se encuentra anulada.');
            }

            $detalles = \App\Models\DetalleCompra::where('id_compra', $compra->id_compra)
                ->with(['producto', 'variante.tallaRelacion', 'variante.colorRelacion', 'piezaUnica'])
                ->lockForUpdate()
                ->get();

            // 1. Verificación preliminar de integridad antes de hacer cambios
            foreach ($detalles as $det) {
                if ($det->anulado) {
                    continue;
                }

                if ($det->id_variante) {
                    $variante = VarianteProducto::where('id_variante', $det->id_variante)
                        ->lockForUpdate()
                        ->first();

                    if ($variante && $variante->stock_actual < $det->cantidad) {
                        $prodNombre = $det->producto?->nombre_p ?? 'Producto';
                        $talla = $det->variante?->tallaRelacion?->valor ?? 'S/T';
                        $color = $det->variante?->colorRelacion?->nombre ?? 'S/C';
                        throw new \App\Exceptions\CompraException(
                            "No se puede anular la compra: ya se han vendido unidades de \"{$prodNombre}\" (Talla: {$talla}, Color: {$color}). " .
                            "Stock actual disponible: {$variante->stock_actual}, unidades a revertir: {$det->cantidad}."
                        );
                    }
                } elseif ($det->id_pieza) {
                    $pieza = PiezaUnica::where('id_pieza', $det->id_pieza)
                        ->lockForUpdate()
                        ->first();

                    if ($pieza && $pieza->estado !== EstadoPieza::DISPONIBLE) {
                        $codBarra = $pieza->codigo_barra ?? "#{$pieza->id_pieza}";
                        $estadoNom = $pieza->estado?->value ?? 'no disponible';
                        throw new \App\Exceptions\CompraException(
                            "No se puede anular la compra: la pieza única con código \"{$codBarra}\" se encuentra en estado \"{$estadoNom}\" (vendida o alquilada)."
                        );
                    }
                }
            }

            // 2. Reversión física de inventario
            foreach ($detalles as $det) {
                if ($det->anulado) {
                    continue;
                }

                if ($det->id_variante) {
                    $variante = VarianteProducto::where('id_variante', $det->id_variante)
                        ->lockForUpdate()
                        ->first();
                    if ($variante) {
                        $variante->stock_actual = max(0, $variante->stock_actual - $det->cantidad);
                        $variante->save();
                    }
                } elseif ($det->id_pieza) {
                    $pieza = PiezaUnica::where('id_pieza', $det->id_pieza)
                        ->lockForUpdate()
                        ->first();
                    if ($pieza) {
                        $pieza->estado = EstadoPieza::BAJA;
                        $pieza->save();
                    }
                }

                $det->update(['anulado' => true]);
            }

            // 3. Actualizar estado y auditoría de la compra
            $compra->update([
                'estado'               => 'anulada',
                'fecha_anulacion'      => now(),
                'id_usuario_anulacion' => $idAdmin,
                'motivo_anulacion'     => $motivo,
            ]);

            // 4. Desvincular de movimiento financiero (para que no reste en caja ni sume en libro de caja)
            DB::table('movimiento_financiero')
                ->where('id_compra', $compra->id_compra)
                ->update(['anulado' => true]);

            Log::warning("Compra ID {$compra->id_compra} ANULADA por el usuario ID {$idAdmin}. Motivo: {$motivo}");

            self::invalidarCacheCompras();

            return $compra;
        });
    }

    /**
     * Actualiza metadatos y/o detalles de una compra existente (solo admin).
     *
     * @throws \App\Exceptions\CompraException
     */
    public function actualizar(\App\Models\Compra $compra, array $datos, int $idAdmin): array
    {
        return DB::transaction(function () use ($compra, $datos, $idAdmin) {
            $compra = \App\Models\Compra::where('id_compra', $compra->id_compra)
                ->lockForUpdate()
                ->first();

            if (! $compra) {
                throw new \App\Exceptions\CompraException('La compra seleccionada no existe.');
            }

            if ($compra->estado === 'anulada') {
                throw new \App\Exceptions\CompraException('No se puede editar una compra que ya se encuentra anulada.');
            }

            $camposActualizar = [];

            if (isset($datos['fecha_compra'])) {
                $camposActualizar['fecha_compra'] = Carbon::parse($datos['fecha_compra']);
            }
            if (isset($datos['metodo_pago'])) {
                $camposActualizar['metodo_pago'] = $datos['metodo_pago'];
            }
            if (isset($datos['fuente_fondos'])) {
                $camposActualizar['fuente_fondos'] = $datos['fuente_fondos'];
            }
            if (array_key_exists('notas', $datos)) {
                $camposActualizar['notas'] = $datos['notas'];
            }

            // Si vienen items/detalles para ajustar cantidades o precios
            if (!empty($datos['detalles']) && is_array($datos['detalles'])) {
                foreach ($datos['detalles'] as $itemData) {
                    $idDetalle = $itemData['id_detalle_compra'] ?? null;
                    if (! $idDetalle) continue;

                    $detalle = \App\Models\DetalleCompra::where('id_detalle_compra', $idDetalle)
                        ->where('id_compra', $compra->id_compra)
                        ->lockForUpdate()
                        ->first();

                    if (! $detalle || $detalle->anulado) continue;

                    $nuevaCantidad = isset($itemData['cantidad']) ? max(1, (int)$itemData['cantidad']) : $detalle->cantidad;
                    $nuevoPrecio = isset($itemData['precio_compra_unitario']) ? max(0, (float)$itemData['precio_compra_unitario']) : (float)$detalle->precio_compra_unitario;

                    // Ajustar stock y/o precio_compra en variante y producto
                    if ($detalle->id_variante && ($nuevaCantidad !== $detalle->cantidad || $nuevoPrecio > 0)) {
                        $delta = $nuevaCantidad - $detalle->cantidad;
                        $variante = VarianteProducto::where('id_variante', $detalle->id_variante)->lockForUpdate()->first();

                        if ($variante) {
                            if ($delta < 0 && $variante->stock_actual < abs($delta)) {
                                throw new \App\Exceptions\CompraException(
                                    "No se puede reducir la cantidad comprada a {$nuevaCantidad}: el stock actual ({$variante->stock_actual}) no cubre la reducción."
                                );
                            }
                            $variante->stock_actual += $delta;
                            if ($nuevoPrecio > 0) {
                                $variante->precio_compra = $nuevoPrecio;
                            }
                            $variante->save();
                        }
                    }

                    if ($detalle->id_pieza && $nuevoPrecio > 0) {
                        DB::table('piezas_unicas')
                            ->where('id_pieza', $detalle->id_pieza)
                            ->update(['precio_compra' => $nuevoPrecio]);
                    }

                    if ($nuevoPrecio > 0 && $detalle->id_producto) {
                        DB::table('productos')
                            ->where('id_producto', $detalle->id_producto)
                            ->update([
                                'precio_compra'  => $nuevoPrecio,
                                'actualizado_en' => now(),
                            ]);
                    }

                    $nuevoSubtotal = round($nuevaCantidad * $nuevoPrecio, 2);
                    $detalle->update([
                        'cantidad'               => $nuevaCantidad,
                        'precio_compra_unitario' => $nuevoPrecio,
                        'subtotal'               => $nuevoSubtotal,
                    ]);
                }

                // Recalcular monto total de la compra
                $nuevoTotal = (float) \App\Models\DetalleCompra::where('id_compra', $compra->id_compra)
                    ->where('anulado', false)
                    ->sum('subtotal');
                $camposActualizar['monto_total'] = round($nuevoTotal, 2);
            }

            if (!empty($camposActualizar)) {
                $compra->update($camposActualizar);
            }

            // Sincronizar movimiento_financiero
            $movFin = \App\Models\MovimientoFinanciero::where('id_compra', $compra->id_compra)->first();
            if ($movFin) {
                $fuenteActual = $camposActualizar['fuente_fondos'] ?? $compra->fuente_fondos;
                $idCaja = null;
                if ($fuenteActual === 'caja') {
                    // Bloquear cajas cerradas durante la transacción para evitar gasto concurrente
                    DB::table('cajas')
                        ->where('estado', 'cerrada')
                        ->where('es_prueba', false)
                        ->lockForUpdate()
                        ->get(['id_caja']);

                    $saldoInfo = $this->obtenerSaldoCajasCerradas($compra->id_compra);
                    $montoTotalCents = (int) round((float) $compra->monto_total * 100);
                    if ($montoTotalCents > $saldoInfo['saldo_disponible_cents']) {
                        throw new \App\Exceptions\CompraException(
                            sprintf(
                                'Fondos insuficientes en cajas cerradas. Disponible: Bs %.2f, monto requerido: Bs %.2f.',
                                $saldoInfo['saldo_disponible'],
                                (float) $compra->monto_total
                            )
                        );
                    }
                }

                $subtipoMap = [
                    'caja'              => 'compra_inventario',
                    'capital_propio'    => 'compra_capital_propio',
                    'credito_proveedor' => 'compra_credito_proveedor',
                ];

                $movFin->update([
                    'monto'       => $compra->monto_total,
                    'fecha'       => $compra->fecha_compra,
                    'id_caja'     => $idCaja,
                    'subtipo'     => $subtipoMap[$fuenteActual] ?? 'compra_inventario',
                    'descripcion' => "Compra #{$compra->id_compra} ({$fuenteActual})",
                ]);
            }

            self::invalidarCacheCompras();

            return [
                'id_compra'   => $compra->id_compra,
                'monto_total' => (float) $compra->monto_total,
            ];
        });
    }

    /**
     * Invalida el caché de listado de compras, inventario y catálogo web de forma atómica y sincronizada.
     */
    public static function invalidarCacheCompras(): void
    {
        try {
            $defaultStore = config('cache.default', 'file');
            if ($defaultStore === 'redis') {
                Cache::store('redis')->tags(['compras'])->flush();
            } else {
                foreach ([15, 25, 50, 100] as $pp) {
                    foreach (['creado_en', 'id_compra', 'fecha_compra', 'monto_total'] as $sb) {
                        foreach (['desc', 'asc'] as $sd) {
                            Cache::forget("compras_lista_p1_pp{$pp}_{$sb}_{$sd}");
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Error al invalidar cache de compras.', ['error' => $e->getMessage()]);
        }

        // Invalidación atómica cruzada: Inventario y Catálogo Web
        try {
            ProductoService::invalidarCache();
            CatalogoService::triggerDeferredRefresh();
        } catch (\Throwable $e) {
            Log::warning('Error al invalidar cache cruzada de productos/catalogo desde compras.', ['error' => $e->getMessage()]);
        }
    }
}
