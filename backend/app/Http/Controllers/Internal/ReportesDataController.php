<?php

namespace App\Http\Controllers\Internal;

use App\Enums\EstadoVenta;
use App\Http\Controllers\Controller;
use App\Models\Venta;
use App\Services\Concerns\FiltroFechaTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ReportesDataController
 *
 * Endpoint interno de solo lectura para proveer datos crudos transaccionales
 * al microservicio analítico de Python (FastAPI + Pandas).
 */
class ReportesDataController extends Controller
{
    use FiltroFechaTrait;

    /**
     * GET /api/internal/reportes-data/ventas
     */
    public function ventas(Request $request): JsonResponse
    {
        $filtros = $request->all();
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        $fetchVentas = function (?Carbon $desde, ?Carbon $hasta) use ($filtros) {
            $q = Venta::query()
                ->with([
                    'usuario:id_usuario,nombre',
                    'metodoPago:id_metodo_p,nombre',
                    'detalles' => fn ($dq) => $dq
                        ->select('id_detalle_v', 'id_venta', 'id_variante', 'id_pieza', 'cantidad', 'precio_unitario', 'subtotal', 'anulado')
                        ->with([
                            'variante.producto.categoria.inventario:id_inventario,nombre',
                            'pieza.producto.categoria.inventario:id_inventario,nombre',
                        ]),
                ])
                ->orderByDesc('fecha_hora');

            $this->aplicarFiltroFecha($q, 'fecha_hora', $desde, $hasta);

            if (!empty($filtros['id_usuario'])) {
                $q->where('id_usuario', (int) $filtros['id_usuario']);
            }
            if (!empty($filtros['id_metodo_pago'])) {
                $q->where('id_metodo_pago', (int) $filtros['id_metodo_pago']);
            }
            if (!empty($filtros['estado']) && strtolower($filtros['estado']) !== 'todos') {
                $st = strtolower($filtros['estado']);
                if (in_array($st, ['completada', 'emitido', 'emitidos', 'completados'])) {
                    $q->whereIn('estado', ['completada', 'emitido']);
                } elseif (in_array($st, ['anulada', 'anulado', 'anulados', 'anuladas'])) {
                    $q->whereIn('estado', ['anulada', 'anulado']);
                } elseif (in_array($st, ['devuelta', 'devuelto', 'devueltos', 'devueltas'])) {
                    $q->whereIn('estado', ['devuelta', 'devuelto']);
                } else {
                    $q->where('estado', $st);
                }
            }

            if (!empty($filtros['buscar'])) {
                $b = trim($filtros['buscar']);
                $q->where(function ($sq) use ($b) {
                    $sq->where('numero_boleta', 'ILIKE', "%{$b}%")
                        ->orWhere('id_venta', is_numeric($b) ? (int) $b : 0);
                });
            }


            return $q->get()->map(function ($v) {
                $items = $v->detalles->map(function ($d) {
                    $cat = $d->variante?->producto?->categoria?->inventario?->nombre
                        ?? $d->pieza?->producto?->categoria?->inventario?->nombre
                        ?? 'General';

                    $nom = $d->variante?->producto?->nombre_p
                        ?? $d->pieza?->producto?->nombre_p
                        ?? '(Producto)';

                    return [
                        'nombre'          => $nom,
                        'categoria'       => $cat,
                        'cantidad'        => (int) $d->cantidad,
                        'precio_unitario' => (float) $d->precio_unitario,
                        'subtotal'        => (float) $d->subtotal,
                        'anulado'         => (bool) $d->anulado,
                    ];
                })->values()->all();

                return [
                    'id_venta'       => $v->id_venta,
                    'numero_boleta'  => $v->numero_boleta,
                    'fecha_hora'     => $v->fecha_hora?->toIso8601String(),
                    'estado'         => $v->estado instanceof \BackedEnum ? $v->estado->value : $v->estado,
                    'total'          => (float) $v->total,
                    'subtotal'       => (float) $v->subtotal,
                    'descuento'      => (float) $v->descuento,
                    'monto_recibido' => $v->monto_recibido !== null ? (float) $v->monto_recibido : null,
                    'cambio'         => $v->cambio !== null ? (float) $v->cambio : null,
                    'vendedor'       => $v->usuario?->nombre,
                    'id_usuario'     => $v->id_usuario,
                    'metodo_pago'    => $v->metodoPago?->nombre,
                    'items'          => $items,
                ];
            })->all();
        };

        $datosActuales   = $fetchVentas($inicio, $fin);
        $datosAnteriores = $rangoAnterior ? $fetchVentas($rangoAnterior[0], $rangoAnterior[1]) : [];
        $datosYoY        = $rangoAnioAnterior ? $fetchVentas($rangoAnioAnterior[0], $rangoAnioAnterior[1]) : [];

        return response()->json([
            'periodo' => [
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio?->toDateString(),
                'fin'    => $fin?->toDateString(),
            ],
            'ventas'           => $datosActuales,
            'datos_actuales'   => $datosActuales,
            'datos_anteriores' => $datosAnteriores,
            'datos_yoy'        => $datosYoY,
        ]);

    }

    /**
     * GET /api/internal/reportes-data/alquileres
     */
    public function alquileres(Request $request): JsonResponse
    {
        $filtros = $request->all();
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        $fetchAlquileres = function (?Carbon $desde, ?Carbon $hasta) use ($filtros) {
            $q = DB::table('alquileres')
                ->leftJoin('clientes', 'alquileres.id_cliente', '=', 'clientes.id_cliente')
                ->leftJoin('usuarios', 'alquileres.id_usuario', '=', 'usuarios.id_usuario')
                ->leftJoin('garantias_alquiler', 'alquileres.id_garantia', '=', 'garantias_alquiler.id_garantia')
                ->select(
                    'alquileres.*',
                    'clientes.nombre as cliente_nombre',
                    'clientes.telefono as cliente_telefono',
                    'usuarios.nombre as vendedor_nombre',
                    'garantias_alquiler.tipo as garantia_tipo',
                    'garantias_alquiler.monto as garantia_monto',
                    'garantias_alquiler.devuelto as garantia_devuelto'
                )
                ->orderByDesc('alquileres.fecha_alquiler');

            $this->aplicarFiltroFecha($q, 'alquileres.fecha_alquiler', $desde, $hasta);

            if (!empty($filtros['id_usuario'])) {
                $q->where('alquileres.id_usuario', (int) $filtros['id_usuario']);
            }
            if (!empty($filtros['estado']) && strtolower($filtros['estado']) !== 'todos') {
                $q->where('alquileres.estado', strtolower($filtros['estado']));
            }
            if (!empty($filtros['buscar'])) {
                $b = trim($filtros['buscar']);
                $cleanId = preg_replace('/[^0-9]/', '', $b);
                $q->where(function ($sq) use ($b, $cleanId) {
                    $sq->where('clientes.nombre', 'ILIKE', "%{$b}%")
                        ->orWhere('clientes.telefono', 'ILIKE', "%{$b}%");
                    if (!empty($cleanId)) {
                        $sq->orWhere('alquileres.id_alquiler', (int) $cleanId);
                    }
                });
            }

            $rows = $q->get();
            $ids = $rows->pluck('id_alquiler')->all();

            // Cargar items de prendas
            $detalles = DB::table('detalle_alquileres')
                ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
                ->leftJoin('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
                ->leftJoin('inventarios', 'categoria_inventarios.id_inventario', '=', 'inventarios.id_inventario')
                ->whereIn('detalle_alquileres.id_alquiler', $ids)
                ->select(
                    'detalle_alquileres.id_alquiler',
                    'productos.nombre_p as nombre',
                    'piezas_unicas.codigo_barra as codigo_prenda',
                    'inventarios.nombre as categoria',
                    'detalle_alquileres.precio_alquiler as precio_unitario',
                    'detalle_alquileres.precio_alquiler as subtotal',
                    'detalle_alquileres.condicion_entrega',
                    'detalle_alquileres.condicion_devolucion'
                )->get()->groupBy('id_alquiler');

            return $rows->map(function ($a) use ($detalles) {
                $items = ($detalles->get($a->id_alquiler) ?? collect())->map(fn ($d) => [
                    'nombre'               => $d->nombre,
                    'codigo_prenda'        => $d->codigo_prenda,
                    'categoria'            => $d->categoria ?? 'General',
                    'precio_unitario'      => (float) $d->precio_unitario,
                    'subtotal'             => (float) $d->subtotal,
                    'condicion_entrega'    => $d->condicion_entrega ?? 'Normal',
                    'condicion_devolucion' => $d->condicion_devolucion ?? '-',
                ])->all();

                return [
                    'id_alquiler'           => $a->id_alquiler,
                    'codigo_reserva'        => "#ALQ-{$a->id_alquiler}",
                    'cliente'               => trim($a->cliente_nombre) ?: 'Cliente General',
                    'telefono'              => $a->cliente_telefono,
                    'fecha_inicio'          => $a->fecha_alquiler,
                    'fecha_fin_prevista'    => $a->fecha_devolucion_estimada,
                    'fecha_devolucion_real' => $a->fecha_devolucion_real,
                    'estado'                => $a->estado,
                    'total_alquiler'        => (float) $a->total_alquiler,
                    'deposito_garantia'     => (float) ($a->garantia_monto ?? 0),
                    'garantia'              => [
                        'tipo'     => $a->garantia_tipo ?? 'efectivo',
                        'monto'    => (float) ($a->garantia_monto ?? 0),
                        'devuelto' => (bool) ($a->garantia_devuelto ?? false),
                    ],
                    'multa_retraso'         => (float) ($a->multa_retraso ?? 0),
                    'multa_danio'           => (float) ($a->multa_danio ?? 0),
                    'vendedor'              => $a->vendedor_nombre,
                    'id_usuario'            => $a->id_usuario,
                    'items'                 => $items,
                ];
            })->all();
        };


        $datosActuales   = $fetchAlquileres($inicio, $fin);
        $datosAnteriores = $rangoAnterior ? $fetchAlquileres($rangoAnterior[0], $rangoAnterior[1]) : [];
        $datosYoY        = $rangoAnioAnterior ? $fetchAlquileres($rangoAnioAnterior[0], $rangoAnioAnterior[1]) : [];

        // Garantías Retenidas directas
        $garantias = DB::table('garantias_alquiler')
            ->where('devuelto', false)
            ->select('id_garantia', 'monto', 'tipo as tipo_garantia')
            ->get()->all();


        return response()->json([
            'periodo' => [
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio?->toDateString(),
                'fin'    => $fin?->toDateString(),
            ],
            'alquileres'       => $datosActuales,
            'datos_actuales'   => $datosActuales,
            'datos_anteriores' => $datosAnteriores,
            'datos_yoy'        => $datosYoY,
            'garantias'        => $garantias,
        ]);

    }

    /**
     * GET /api/internal/reportes-data/productos
     */
    public function productos(Request $request): JsonResponse
    {
        $filtros = $request->all();
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        $categorias = DB::table('inventarios')


            ->where('activo', true)
            ->select('id_inventario', 'nombre')
            ->orderBy('nombre')
            ->get()->all();

        $fetchProductos = function (?Carbon $desde, ?Carbon $hasta) use ($filtros) {
            $q = DB::table('productos')
                ->leftJoin('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
                ->leftJoin('inventarios', 'categoria_inventarios.id_inventario', '=', 'inventarios.id_inventario')
                ->leftJoin('marca_p', 'productos.id_marca', '=', 'marca_p.id_marca')
                ->select(
                    'productos.id_producto',
                    'productos.nombre_p as nombre',
                    'productos.codigo_barras as codigo_barras',
                    'productos.tipo_manejo',
                    'productos.stock_minimo',
                    'productos.precio_venta_base as precio_venta',
                    'productos.precio_alquiler_base as precio_alquiler',
                    'productos.precio_compra',
                    DB::raw('COALESCE(inventarios.id_inventario, categoria_inventarios.id_inventario, 0) as id_inventario'),
                    DB::raw('COALESCE(inventarios.nombre, categoria_inventarios.nombre, \'General\') as categoria'),
                    DB::raw('COALESCE(categoria_inventarios.nombre, inventarios.nombre, \'General\') as subcategoria'),
                    'marca_p.nombre as marca'
                )
                ->where('productos.activo', true);

            if (!empty($filtros['id_categoria'])) {
                $idCat = (int) $filtros['id_categoria'];
                $q->where(function ($sq) use ($idCat) {
                    $sq->where('categoria_inventarios.id_categoria', $idCat)
                       ->orWhere('inventarios.id_inventario', $idCat);
                });
            }
            if (!empty($filtros['id_inventario'])) {
                $idInv = (int) $filtros['id_inventario'];
                $q->where(function ($sq) use ($idInv) {
                    $sq->where('inventarios.id_inventario', $idInv)
                       ->orWhere('categoria_inventarios.id_inventario', $idInv);
                });
            }
            if (!empty($filtros['buscar'])) {
                $b = trim($filtros['buscar']);
                $cleanId = preg_replace('/[^0-9]/', '', $b);
                $q->where(function ($sq) use ($b, $cleanId) {
                    $sq->where('productos.nombre_p', 'ILIKE', "%{$b}%")
                       ->orWhere('productos.codigo_barras', 'ILIKE', "%{$b}%");
                    if (!empty($cleanId)) {
                        $sq->orWhere('productos.id_producto', (int) $cleanId);
                    }
                });
            }

            if (!empty($filtros['tipo_manejo']) && $filtros['tipo_manejo'] !== 'todos') {
                $q->where('productos.tipo_manejo', strtolower($filtros['tipo_manejo']));
            }

            $rows = $q->get();
            $prodIds = $rows->pluck('id_producto')->all();

            // Ventas agregadas por producto en el período
            $qVentas = DB::table('detalle_venta')
                ->join('ventas', 'detalle_venta.id_venta', '=', 'ventas.id_venta')
                ->leftJoin('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
                ->leftJoin('piezas_unicas', 'detalle_venta.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, 'completada', 'emitido'])
                ->where('detalle_venta.anulado', false);

            $this->aplicarFiltroFecha($qVentas, 'ventas.fecha_hora', $desde, $hasta);

            $statsVentas = (clone $qVentas)
                ->selectRaw('
                    COALESCE(variantes_producto.id_producto, piezas_unicas.id_producto) as id_producto,
                    SUM(detalle_venta.cantidad) as total_unidades,
                    SUM(detalle_venta.subtotal) as total_monto
                ')
                ->groupByRaw('COALESCE(variantes_producto.id_producto, piezas_unicas.id_producto)')
                ->pluck('total_monto', 'id_producto');

            $statsUnidades = (clone $qVentas)
                ->selectRaw('
                    COALESCE(variantes_producto.id_producto, piezas_unicas.id_producto) as id_producto,
                    SUM(detalle_venta.cantidad) as total_unidades
                ')
                ->groupByRaw('COALESCE(variantes_producto.id_producto, piezas_unicas.id_producto)')
                ->pluck('total_unidades', 'id_producto');

            // Alquileres agregados por producto en el período
            $qAlquileres = DB::table('detalle_alquileres')
                ->join('alquileres', 'detalle_alquileres.id_alquiler', '=', 'alquileres.id_alquiler')
                ->join('piezas_unicas', 'detalle_alquileres.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->whereNotIn('alquileres.estado', ['cancelado', 'cancelada']);

            $this->aplicarFiltroFecha($qAlquileres, 'alquileres.fecha_alquiler', $desde, $hasta);

            $statsAlquileresMonto = (clone $qAlquileres)
                ->selectRaw('
                    piezas_unicas.id_producto,
                    SUM(detalle_alquileres.precio_alquiler) as total_monto
                ')
                ->groupBy('piezas_unicas.id_producto')
                ->pluck('total_monto', 'id_producto');

            $statsAlquileresUnidades = (clone $qAlquileres)
                ->selectRaw('
                    piezas_unicas.id_producto,
                    COUNT(detalle_alquileres.id_detalle_a) as total_unidades
                ')
                ->groupBy('piezas_unicas.id_producto')
                ->pluck('total_unidades', 'id_producto');

            // Stock actual por producto
            $stockVariantes = DB::table('variantes_producto')
                ->where('activo', true)
                ->whereIn('id_producto', $prodIds)
                ->groupBy('id_producto')
                ->selectRaw('id_producto, SUM(stock_actual) as total_stock')
                ->pluck('total_stock', 'id_producto');

            $stockPiezas = DB::table('piezas_unicas')
                ->whereIn('estado', ['disponible', 'reservada', 'alquilada', 'mantenimiento'])
                ->whereIn('id_producto', $prodIds)
                ->groupBy('id_producto')
                ->selectRaw('id_producto, COUNT(id_pieza) as total_stock')
                ->pluck('total_stock', 'id_producto');

            $fotos = DB::table('fotos_producto')
                ->whereIn('id_producto', $prodIds)
                ->orderByDesc('es_principal')
                ->orderBy('orden')
                ->select('id_producto', 'url')
                ->get()
                ->groupBy('id_producto');

            $variantesList = DB::table('variantes_producto')
                ->leftJoin('tallas', 'variantes_producto.id_talla', '=', 'tallas.id_talla')
                ->leftJoin('colores', 'variantes_producto.id_color', '=', 'colores.id_color')
                ->where('variantes_producto.activo', true)
                ->whereIn('variantes_producto.id_producto', $prodIds)
                ->select(
                    'variantes_producto.id_variante as id',
                    'variantes_producto.id_producto',
                    'variantes_producto.codigo_barra',
                    'tallas.valor as talla',
                    'colores.nombre as color',
                    'colores.codigo_hex',
                    'variantes_producto.stock_actual',
                    'variantes_producto.precio_venta'
                )
                ->get()
                ->groupBy('id_producto');

            $piezasList = DB::table('piezas_unicas')
                ->leftJoin('tallas', 'piezas_unicas.id_talla', '=', 'tallas.id_talla')
                ->leftJoin('colores', 'piezas_unicas.id_color', '=', 'colores.id_color')
                ->whereIn('piezas_unicas.id_producto', $prodIds)
                ->select(
                    'piezas_unicas.id_pieza as id',
                    'piezas_unicas.id_producto',
                    'piezas_unicas.codigo_barra',
                    'tallas.valor as talla',
                    'colores.nombre as color',
                    'colores.codigo_hex',
                    'piezas_unicas.estado',
                    'piezas_unicas.precio_venta',
                    'piezas_unicas.precio_alquiler'
                )
                ->get()
                ->groupBy('id_producto');

            return $rows->map(function ($p) use ($statsVentas, $statsUnidades, $statsAlquileresMonto, $statsAlquileresUnidades, $stockVariantes, $stockPiezas, $fotos, $variantesList, $piezasList, $filtros) {
                $stk = (int) ($p->tipo_manejo === 'stock'
                    ? ($stockVariantes->get($p->id_producto) ?? 0)
                    : ($stockPiezas->get($p->id_producto) ?? 0));

                $min = (int) ($p->stock_minimo ?? 0);
                $estadoStock = $stk <= 0 ? 'agotado' : ($stk <= $min ? 'bajo' : 'normal');

                if (!empty($filtros['estado_stock']) && $filtros['estado_stock'] !== 'todos') {
                    if ($filtros['estado_stock'] !== $estadoStock) {
                        return null;
                    }
                }

                $undVentas = (int) ($statsUnidades->get($p->id_producto) ?? 0);
                $ingVentas = (float) ($statsVentas->get($p->id_producto) ?? 0.0);

                $undAlquileres = (int) ($statsAlquileresUnidades->get($p->id_producto) ?? 0);
                $ingAlquileres = (float) ($statsAlquileresMonto->get($p->id_producto) ?? 0.0);

                $und = $undVentas + $undAlquileres;
                $ing = $ingVentas + $ingAlquileres;
                $costo = (float) ($p->precio_compra ?? 0.0);
                $utilidad = max(0.0, $ing - ($undVentas * $costo));
                $thumbnail = ($fotos->get($p->id_producto) ?? collect())->first()?->url ?? null;

                $subItems = $p->tipo_manejo === 'pieza_unica'
                    ? ($piezasList->get($p->id_producto) ?? collect())->map(fn ($pz) => [
                        'id'              => $pz->id,
                        'codigo_barra'    => $pz->codigo_barra,
                        'talla'           => $pz->talla ?? 'Única',
                        'color'           => $pz->color ?? 'Varios',
                        'codigo_hex'      => $pz->codigo_hex,
                        'estado'          => $pz->estado,
                        'estado_label'    => ucfirst($pz->estado ?? 'disponible'),
                        'precio_venta'    => (float) $pz->precio_venta,
                        'precio_alquiler' => (float) $pz->precio_alquiler,
                    ])->all()
                    : ($variantesList->get($p->id_producto) ?? collect())->map(fn ($va) => [
                        'id'           => $va->id,
                        'codigo_barra' => $va->codigo_barra,
                        'talla'        => $va->talla ?? 'Única',
                        'color'        => $va->color ?? 'Varios',
                        'codigo_hex'   => $va->codigo_hex,
                        'stock_actual' => (int) $va->stock_actual,
                        'precio_venta' => (float) $va->precio_venta,
                    ])->all();

                return [
                    'id_producto'       => $p->id_producto,
                    'nombre'            => $p->nombre,
                    'codigo_barras'     => $p->codigo_barras,
                    'categoria'         => $p->categoria ?? 'General',
                    'subcategoria'      => $p->subcategoria ?? 'General',
                    'marca'             => $p->marca ?? 'General',
                    'id_inventario'     => $p->id_inventario,
                    'tipo_manejo'       => $p->tipo_manejo,
                    'stock_actual'      => $stk,
                    'stock_minimo'      => $min,
                    'precio_venta'      => (float) $p->precio_venta,
                    'precio_alquiler'   => (float) $p->precio_alquiler,
                    'precio_compra'     => $costo,
                    'unidades_vendidas' => $und,
                    'unidades_comercializadas' => $und,
                    'ingresos'          => $ing,
                    'ingresos_ventas'   => $ingVentas,
                    'ingresos_alquiler' => $ingAlquileres,
                    'utilidad'          => $utilidad,
                    'estado_stock'      => $estadoStock,
                    'thumbnail_url'     => $thumbnail,
                    'variantes_piezas'  => $subItems,
                ];
            })->filter()->values()->all();
        };


        // Distribución Talla y Color global
        $tallasVar = DB::table('variantes_producto')
            ->join('tallas', 'variantes_producto.id_talla', '=', 'tallas.id_talla')
            ->where('variantes_producto.activo', true)
            ->select('tallas.valor as label', DB::raw('SUM(variantes_producto.stock_actual) as count'))
            ->groupBy('tallas.valor')
            ->get();

        $tallasPza = DB::table('piezas_unicas')
            ->join('tallas', 'piezas_unicas.id_talla', '=', 'tallas.id_talla')
            ->whereIn('piezas_unicas.estado', ['disponible', 'reservada', 'alquilada', 'mantenimiento'])
            ->select('tallas.valor as label', DB::raw('COUNT(piezas_unicas.id_pieza) as count'))
            ->groupBy('tallas.valor')
            ->get();

        $tallasMap = [];
        foreach ($tallasVar->concat($tallasPza) as $t) {
            $lbl = trim($t->label) ?: 'Única';
            $tallasMap[$lbl] = ($tallasMap[$lbl] ?? 0) + (int) $t->count;
        }

        $coloresVar = DB::table('variantes_producto')
            ->join('colores', 'variantes_producto.id_color', '=', 'colores.id_color')
            ->where('variantes_producto.activo', true)
            ->select('colores.nombre as label', 'colores.codigo_hex', DB::raw('SUM(variantes_producto.stock_actual) as count'))
            ->groupBy('colores.nombre', 'colores.codigo_hex')
            ->get();

        $coloresPza = DB::table('piezas_unicas')
            ->join('colores', 'piezas_unicas.id_color', '=', 'colores.id_color')
            ->whereIn('piezas_unicas.estado', ['disponible', 'reservada', 'alquilada', 'mantenimiento'])
            ->select('colores.nombre as label', 'colores.codigo_hex', DB::raw('COUNT(piezas_unicas.id_pieza) as count'))
            ->groupBy('colores.nombre', 'colores.codigo_hex')
            ->get();

        $coloresMap = [];
        foreach ($coloresVar->concat($coloresPza) as $c) {
            $lbl = trim($c->label) ?: 'Varios';
            if (!isset($coloresMap[$lbl])) {
                $coloresMap[$lbl] = ['label' => $lbl, 'codigo_hex' => $c->codigo_hex, 'count' => 0];
            }
            $coloresMap[$lbl]['count'] += (int) $c->count;
        }

        return response()->json([
            'periodo' => [
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio?->toDateString(),
                'fin'    => $fin?->toDateString(),
            ],
            'categorias_lista' => $categorias,
            'distribucion_talla_color' => [
                'tallas'  => collect($tallasMap)->map(fn ($cnt, $lbl) => ['label' => $lbl, 'count' => $cnt, 'color' => '#6366f1'])->values()->all(),
                'colores' => collect($coloresMap)->values()->all(),
            ],
            'productos'        => $fetchProductos($inicio, $fin),
            'datos_anteriores' => $rangoAnterior ? $fetchProductos($rangoAnterior[0], $rangoAnterior[1]) : [],
            'datos_yoy'        => $rangoAnioAnterior ? $fetchProductos($rangoAnioAnterior[0], $rangoAnioAnterior[1]) : [],
        ]);


    }


    /**
     * GET /api/internal/reportes-data/financiero
     */
    public function financiero(Request $request): JsonResponse
    {
        $filtros = $request->all();
        [$inicio, $fin] = $this->resolverRango($filtros);
        $rangoAnterior  = $this->resolverRangoAnterior($filtros);

        $fetchMovimientos = function (?Carbon $desde, ?Carbon $hasta) use ($filtros) {
            $q = DB::table('vw_libro_caja');
            $this->aplicarFiltroFecha($q, 'fecha', $desde, $hasta);

            if (!empty($filtros['tipo']) && $filtros['tipo'] !== 'todos') {
                $q->where('tipo', strtolower($filtros['tipo']));
            }

            if (!empty($filtros['buscar'])) {
                $b = trim($filtros['buscar']);
                $cleanId = preg_replace('/[^0-9]/', '', $b);
                $q->where(function ($sq) use ($b, $cleanId) {
                    $sq->where('descripcion', 'ILIKE', "%{$b}%")
                       ->orWhere('categoria', 'ILIKE', "%{$b}%");
                    if (!empty($cleanId)) {
                        $sq->orWhere('id_financiero', (int) $cleanId);
                    }
                });
            }

            return $q->get()->map(fn ($r) => [
                'id_financiero' => $r->id_financiero,
                'fecha'         => $r->fecha,
                'usuario'       => $r->usuario ?? 'Admin',
                'descripcion'   => $r->descripcion ?? 'Movimiento',
                'categoria'     => $r->categoria ?? 'General',
                'tipo'          => $r->tipo,
                'clasificacion' => $r->clasificacion,
                'monto'         => (float) $r->monto,
                'id_venta'      => $r->id_venta,
                'id_alquiler'   => $r->id_alquiler,
            ])->all();
        };

        // Snapshot Patrimonial
        $ingHist = (float) DB::table('vw_libro_caja')->where('tipo', 'ingreso')->sum('monto');
        $egrHist = (float) DB::table('vw_libro_caja')->where('tipo', 'egreso')->sum('monto');
        $saldoLiquido = $ingHist - $egrHist;

        $prodsSinCosto = DB::table('productos')
            ->where('activo', true)
            ->where(fn ($q) => $q->whereNull('precio_compra')->orWhere('precio_compra', '<=', 0))
            ->count();

        $costoVariantes = (float) DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('variantes_producto.activo', true)
            ->sum(DB::raw('variantes_producto.stock_actual * COALESCE(productos.precio_compra, 0)'));

        $ventaVariantes = (float) DB::table('variantes_producto')
            ->join('productos', 'variantes_producto.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->where('variantes_producto.activo', true)
            ->sum(DB::raw('variantes_producto.stock_actual * COALESCE(variantes_producto.precio_venta, productos.precio_venta_base)'));

        $costoPiezas = (float) DB::table('piezas_unicas')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->whereIn('piezas_unicas.estado', ['disponible', 'reservada', 'alquilada', 'en_mantenimiento'])
            ->sum(DB::raw('COALESCE(productos.precio_compra, 0)'));

        $ventaPiezas = (float) DB::table('piezas_unicas')
            ->join('productos', 'piezas_unicas.id_producto', '=', 'productos.id_producto')
            ->where('productos.activo', true)
            ->whereIn('piezas_unicas.estado', ['disponible', 'reservada', 'alquilada', 'en_mantenimiento'])
            ->sum(DB::raw('COALESCE(piezas_unicas.precio_venta, productos.precio_venta_base)'));

        $valorCosto = $costoVariantes + $costoPiezas;
        $valorVenta = $ventaVariantes + $ventaPiezas;

        // Evolución Mensual
        $evolucion = DB::table('vw_resumen_financiero_mensual')
            ->orderBy('mes', 'desc')
            ->limit(12)
            ->get()
            ->reverse()
            ->values()
            ->map(function ($r) use ($valorCosto) {
                $ing = (float) ($r->ingresos_totales ?? 0);
                $gas = (float) (($r->gastos_corrientes ?? 0) + ($r->gastos_no_corrientes ?? 0));
                $gasCorr = (float) ($r->gastos_corrientes ?? 0);
                $gasNoCorr = (float) ($r->gastos_no_corrientes ?? 0);
                $ret = (float) ($r->retiros_personales ?? 0);
                $utiOp = (float) ($r->utilidad_operativa ?? ($ing - $gasCorr));
                $utiNet = (float) ($r->utilidad_neta_negocio ?? ($ing - $gas));
                $bal = $ing - $gas;

                return [
                    'mes'                  => $r->mes,
                    'label'                => Carbon::parse($r->mes)->locale('es')->shortMonthName . ' ' . Carbon::parse($r->mes)->format('Y'),
                    'ingresos'             => $ing,
                    'gastos'               => $gas,
                    'gastos_corrientes'    => $gasCorr,
                    'gastos_no_corrientes' => $gasNoCorr,
                    'retiros'              => $ret,
                    'utilidad_operativa'   => $utiOp,
                    'utilidad_neta'        => $utiNet,
                    'balance'              => $bal,
                    'capital'              => $bal + $valorCosto,
                ];
            })->all();


        return response()->json([
            'periodo' => [
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio?->toDateString(),
                'fin'    => $fin?->toDateString(),
            ],
            'capital_snapshot' => [
                'fecha_calculo'          => Carbon::now()->format('d/m/Y H:i'),
                'saldo_liquido_caja'     => round($saldoLiquido, 2),
                'valor_inventario_costo' => round($valorCosto, 2),
                'valor_inventario_venta' => round($valorVenta, 2),
                'capital_total_tienda'   => round($saldoLiquido + $valorCosto, 2),
                'productos_sin_costo'    => $prodsSinCosto,
            ],
            'movimientos'       => $fetchMovimientos($inicio, $fin),
            'datos_anteriores'  => $rangoAnterior ? $fetchMovimientos($rangoAnterior[0], $rangoAnterior[1]) : [],
            'evolucion_mensual' => $evolucion,
        ]);
    }

    /**
     * GET /api/internal/reportes-data/general
     */
    public function general(Request $request): JsonResponse
    {
        $filtros = $request->all();
        [$inicio, $fin]    = $this->resolverRango($filtros);
        $rangoAnterior     = $this->resolverRangoAnterior($filtros);
        $rangoAnioAnterior = $this->resolverRangoAnioAnterior($filtros);

        $fetchConjunto = function (?Carbon $desde, ?Carbon $hasta) {
            $qVentas = DB::table('ventas')
                ->leftJoin('usuarios', 'ventas.id_usuario', '=', 'usuarios.id_usuario')
                ->whereIn('ventas.estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->aplicarFiltroFecha($qVentas, 'ventas.fecha_hora', $desde, $hasta);
            $ventasRaw = $qVentas->select('ventas.id_venta', 'ventas.fecha_hora', 'ventas.total', 'ventas.estado', 'ventas.id_usuario', 'usuarios.nombre as vendedor')->get();
            $vIds = $ventasRaw->pluck('id_venta')->all();

            $detallesVentas = DB::table('detalle_venta')
                ->leftJoin('variantes_producto', 'detalle_venta.id_variante', '=', 'variantes_producto.id_variante')
                ->leftJoin('piezas_unicas', 'detalle_venta.id_pieza', '=', 'piezas_unicas.id_pieza')
                ->leftJoin('productos', DB::raw('COALESCE(variantes_producto.id_producto, piezas_unicas.id_producto)'), '=', 'productos.id_producto')
                ->leftJoin('categoria_inventarios', 'productos.id_categoria', '=', 'categoria_inventarios.id_categoria')
                ->leftJoin('inventarios', 'categoria_inventarios.id_inventario', '=', 'inventarios.id_inventario')
                ->whereIn('detalle_venta.id_venta', $vIds)
                ->where('detalle_venta.anulado', false)
                ->select(
                    'detalle_venta.id_venta',
                    'productos.id_producto',
                    'productos.nombre_p as nombre',
                    'inventarios.nombre as categoria',
                    'detalle_venta.cantidad',
                    'detalle_venta.subtotal'
                )->get()->groupBy('id_venta');

            $ventas = $ventasRaw->map(function ($v) use ($detallesVentas) {
                $items = ($detallesVentas->get($v->id_venta) ?? collect())->map(fn ($d) => [
                    'id_producto' => $d->id_producto,
                    'nombre'      => $d->nombre ?? '(Producto)',
                    'categoria'   => $d->categoria ?? 'General',
                    'cantidad'    => (int) $d->cantidad,
                    'subtotal'    => (float) $d->subtotal,
                ])->all();

                return [
                    'id_venta'   => $v->id_venta,
                    'fecha_hora' => $v->fecha_hora,
                    'total'      => (float) $v->total,
                    'estado'     => $v->estado,
                    'id_usuario' => $v->id_usuario,
                    'vendedor'   => $v->vendedor ?? 'Vendedor',
                    'items'      => $items,
                ];
            })->all();

            $qAlquileres = DB::table('alquileres')
                ->leftJoin('usuarios', 'alquileres.id_usuario', '=', 'usuarios.id_usuario')
                ->where('alquileres.estado', '!=', 'cancelado');
            $this->aplicarFiltroFecha($qAlquileres, 'alquileres.fecha_alquiler', $desde, $hasta);
            $alquileres = $qAlquileres->select(
                'alquileres.id_alquiler',
                'alquileres.fecha_alquiler as fecha_inicio',
                'alquileres.total_alquiler',
                'alquileres.multa_retraso',
                'alquileres.multa_danio',
                'alquileres.estado',
                'alquileres.id_usuario',
                'usuarios.nombre as vendedor'
            )->get()->map(fn ($a) => [
                'id_alquiler'    => $a->id_alquiler,
                'fecha_inicio'   => $a->fecha_inicio,
                'total_alquiler' => (float) $a->total_alquiler,
                'multa_retraso'  => (float) ($a->multa_retraso ?? 0),
                'multa_danio'    => (float) ($a->multa_danio ?? 0),
                'estado'         => $a->estado,
                'id_usuario'     => $a->id_usuario,
                'vendedor'       => $a->vendedor ?? 'Vendedor',
            ])->all();

            $qGastos = DB::table('vw_libro_caja')
                ->where('tipo', 'egreso')
                ->where(fn ($q) => $q->whereNull('clasificacion')->orWhere('clasificacion', '!=', 'retiro_personal'));
            $this->aplicarFiltroFecha($qGastos, 'fecha', $desde, $hasta);
            $gastos = $qGastos->select('id_financiero', 'fecha', 'monto', 'categoria', 'tipo', 'clasificacion')->get()->all();

            return [$ventas, $alquileres, $gastos];
        };


        [$vAct, $aAct, $gAct] = $fetchConjunto($inicio, $fin);
        [$vAnt, $aAnt, $gAnt] = $rangoAnterior ? $fetchConjunto($rangoAnterior[0], $rangoAnterior[1]) : [[], [], []];
        [$vYoY, $aYoY, $gYoY] = $rangoAnioAnterior ? $fetchConjunto($rangoAnioAnterior[0], $rangoAnioAnterior[1]) : [[], [], []];

        return response()->json([
            'periodo' => [
                'label'  => ucfirst(str_replace('_', ' ', $filtros['periodo'] ?? 'este_mes')),
                'inicio' => $inicio?->toDateString(),
                'fin'    => $fin?->toDateString(),
            ],
            'ventas'                     => $vAct,
            'alquileres'                 => $aAct,
            'gastos'                     => $gAct,
            'datos_anteriores_ventas'     => $vAnt,
            'datos_anteriores_alquileres' => $aAnt,
            'datos_anteriores_gastos'     => $gAnt,
            'datos_yoy_ventas'           => $vYoY,
            'datos_yoy_alquileres'       => $aYoY,
            'datos_yoy_gastos'           => $gYoY,
        ]);
    }
}
