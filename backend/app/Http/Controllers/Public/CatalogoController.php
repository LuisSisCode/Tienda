<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\Public\CatalogoFiltrosRequest;
use App\Http\Resources\CatalogoResource;
use App\Models\Views\CatalogoWeb;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CatalogoController extends Controller
{
    public const DIAS_PRODUCTO_NUEVO = 30;
    public const LIMITE_NOVEDADES_DEFAULT = 8;
    public const LIMITE_NOVEDADES_MAX = 24;
    public const CACHE_TTL = 86400; // 24 horas (invalidación atómica por versiones en Redis)

    /**
     * 5.1 GET /catalogo
     * List all public catalog items with cached response.
     */
    public function index(CatalogoFiltrosRequest $request)
    {
        try {
            $version = Cache::get('publico:version', 1);

            $filtros = [
                'inventario' => $request->query('inventario'),
                'categoria' => $request->query('categoria'),
                'buscar' => $request->query('buscar'),
            ];
            ksort($filtros);

            $cacheKey = 'publico:v' . $version . ':catalogo:' . md5(json_encode($filtros));

            $items = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($request) {
                $query = CatalogoWeb::where('disponible', true);

                $inventario = $request->query('inventario');
                if (is_string($inventario) && trim($inventario) !== '') {
                    $query->where('inventario', trim($inventario));
                }

                $categoria = $request->query('categoria');
                if (is_string($categoria) && trim($categoria) !== '') {
                    $query->where('categoria', trim($categoria));
                }

                $buscarSanitizado = $request->getBuscarSanitizado();
                if ($buscarSanitizado !== null) {
                    $query->where(function ($q) use ($buscarSanitizado) {
                        $q->where('nombre_p', 'ILIKE', '%' . $buscarSanitizado . '%')
                          ->orWhere('descripcion', 'ILIKE', '%' . $buscarSanitizado . '%');
                    });
                }

                $results = $query->orderBy('creado_en', 'desc')->get();

                return CatalogoResource::collection($results)->resolve();
            });

            return response()->json([
                'success' => true,
                'data' => $items
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@index: ' . $e->getMessage(), [
                'exception' => $e,
                'request' => $request->all(),
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de catálogo no disponible en este momento.'
            ], 500);
        }
    }

    /**
     * 5.2 GET /catalogo/{id}
     * Show detailed catalog item (Zero DB hits on Redis cache hit).
     */
    public function show($id)
    {
        // Validación defensiva del ID (previene SQLSTATE[22P02] y SQLSTATE[22003] en PostgreSQL)
        if (!is_numeric($id) || !ctype_digit((string)$id) || (int)$id <= 0 || strlen((string)$id) > 9) {
            return response()->json([
                'success' => false,
                'message' => 'Producto no disponible o inexistente.'
            ], 404);
        }

        $idInt = (int) $id;

        try {
            $version = Cache::get('publico:version', 1);
            $cacheKey = 'publico:v' . $version . ':producto:' . $idInt;

            $data = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($idInt) {
                $item = CatalogoWeb::where('id_producto', $idInt)->where('disponible', true)->first();

                if (!$item) {
                    return null;
                }

                // 1. Fotos
                $fotos = DB::table('fotos_producto')
                    ->where('id_producto', $idInt)
                    ->orderBy('es_principal', 'desc')
                    ->orderBy('orden', 'asc')
                    ->select(['url', 'tipo_foto', 'es_principal', 'orden'])
                    ->get()
                    ->map(function ($foto) {
                        return [
                            'url' => $foto->url,
                            'tipo_foto' => $foto->tipo_foto,
                            'es_principal' => (bool)$foto->es_principal,
                            'orden' => (int)$foto->orden,
                        ];
                    })
                    ->toArray();

                // 2. Opciones/Variantes y Tallas/Colores únicos
                $tipoManejo = is_object($item->tipo_manejo) ? $item->tipo_manejo->value : $item->tipo_manejo;
                $opciones = [];
                $tallas = [];
                $colores = [];

                if ($tipoManejo === 'stock') {
                    $rows = DB::table('variantes_producto')
                        ->leftJoin('tallas', 'variantes_producto.id_talla', '=', 'tallas.id_talla')
                        ->leftJoin('colores', 'variantes_producto.id_color', '=', 'colores.id_color')
                        ->where('variantes_producto.id_producto', $idInt)
                        ->where('variantes_producto.stock_actual', '>', 0)
                        ->where('variantes_producto.activo', true)
                        ->select([
                            'variantes_producto.id_variante',
                            'variantes_producto.codigo_barra',
                            'tallas.id_talla',
                            'tallas.valor as talla_valor',
                            'tallas.tipo_talla as talla_tipo',
                            'colores.id_color',
                            'colores.nombre as color_nombre',
                            'colores.codigo_hex as color_hex',
                            'variantes_producto.precio_venta'
                        ])
                        ->get();

                    foreach ($rows as $row) {
                        $precio_venta = $row->precio_venta !== null ? $row->precio_venta : $item->precio_venta_base;
                        $opciones[] = [
                            'tipo' => 'variante',
                            'id_pieza' => null,
                            'id_variante' => (int)$row->id_variante,
                            'codigo_barra' => $row->codigo_barra,
                            'talla' => $row->talla_valor,
                            'tipo_talla' => $row->talla_tipo,
                            'color' => $row->color_nombre,
                            'codigo_hex' => $row->color_hex,
                            'disponible' => true,
                            'precio_venta' => number_format((float)$precio_venta, 2, '.', ''),
                            'precio_alquiler' => null,
                            'permite_alquiler' => false,
                        ];

                        if ($row->id_talla) {
                            $tallas[$row->id_talla] = [
                                'id_talla' => (int)$row->id_talla,
                                'valor' => $row->talla_valor,
                                'tipo_talla' => $row->talla_tipo,
                            ];
                        }

                        if ($row->id_color) {
                            $colores[$row->id_color] = [
                                'id_color' => (int)$row->id_color,
                                'nombre' => $row->color_nombre,
                                'codigo_hex' => $row->color_hex,
                            ];
                        }
                    }
                } elseif ($tipoManejo === 'pieza_unica') {
                    $rows = DB::table('piezas_unicas')
                        ->leftJoin('tallas', 'piezas_unicas.id_talla', '=', 'tallas.id_talla')
                        ->leftJoin('colores', 'piezas_unicas.id_color', '=', 'colores.id_color')
                        ->where('piezas_unicas.id_producto', $idInt)
                        ->where('piezas_unicas.estado', 'disponible')
                        ->select([
                            'piezas_unicas.id_pieza',
                            'piezas_unicas.codigo_barra',
                            'tallas.id_talla',
                            'tallas.valor as talla_valor',
                            'tallas.tipo_talla as talla_tipo',
                            'colores.id_color',
                            'colores.nombre as color_nombre',
                            'colores.codigo_hex as color_hex',
                            'piezas_unicas.precio_venta',
                            'piezas_unicas.precio_alquiler'
                        ])
                        ->get();

                    foreach ($rows as $row) {
                        $precio_venta = $row->precio_venta !== null ? $row->precio_venta : $item->precio_venta_base;
                        $precio_alquiler = $row->precio_alquiler !== null ? number_format((float)$row->precio_alquiler, 2, '.', '') : null;
                        $permite_alquiler = (bool)$item->permite_alquiler && ($precio_alquiler !== null);

                        $opciones[] = [
                            'tipo' => 'pieza',
                            'id_pieza' => (int)$row->id_pieza,
                            'id_variante' => null,
                            'codigo_barra' => $row->codigo_barra,
                            'talla' => $row->talla_valor,
                            'tipo_talla' => $row->talla_tipo,
                            'color' => $row->color_nombre,
                            'codigo_hex' => $row->color_hex,
                            'disponible' => true,
                            'precio_venta' => number_format((float)$precio_venta, 2, '.', ''),
                            'precio_alquiler' => $precio_alquiler,
                            'permite_alquiler' => $permite_alquiler,
                        ];

                        if ($row->id_talla) {
                            $tallas[$row->id_talla] = [
                                'id_talla' => (int)$row->id_talla,
                                'valor' => $row->talla_valor,
                                'tipo_talla' => $row->talla_tipo,
                            ];
                        }

                        if ($row->id_color) {
                            $colores[$row->id_color] = [
                                'id_color' => (int)$row->id_color,
                                'nombre' => $row->color_nombre,
                                'codigo_hex' => $row->color_hex,
                            ];
                        }
                    }
                }

                $itemArray = (new CatalogoResource($item))->resolve();

                // Extraer el código de barras del producto base si no vino en la vista
                $prodBase = DB::table('productos')->where('id_producto', $idInt)->select(['codigo_barras'])->first();
                if ($prodBase && !empty($prodBase->codigo_barras)) {
                    $itemArray['codigo_barras'] = $prodBase->codigo_barras;
                }

                return array_merge($itemArray, [
                    'fotos' => $fotos,
                    'opciones' => $opciones,
                    'variantes' => $opciones,
                    'tallas' => array_values($tallas),
                    'colores' => array_values($colores),
                ]);
            });

            if (!$data) {
                return response()->json([
                    'success' => false,
                    'message' => 'Producto no disponible o inexistente.'
                ], 404);
            }

            return response()->json([
                'success' => true,
                'data' => $data
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@show: ' . $e->getMessage(), [
                'exception' => $e,
                'id_producto' => $id,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de catálogo no disponible en este momento.'
            ], 500);
        }
    }

    /**
     * 5.3 GET /catalogo/{id}/relacionados
     * Show related items (Zero DB hits on Redis cache hit).
     */
    public function relacionados(Request $request, $id)
    {
        // Validación defensiva del ID (previene excepciones SQL en PostgreSQL)
        if (!is_numeric($id) || !ctype_digit((string)$id) || (int)$id <= 0 || strlen((string)$id) > 9) {
            return response()->json([
                'success' => false,
                'message' => 'Producto no disponible o inexistente.'
            ], 404);
        }

        $idInt = (int) $id;

        try {
            $version = Cache::get('publico:version', 1);
            $cacheKey = 'publico:v' . $version . ':relacionados:' . $idInt;

            $items = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($idInt) {
                $item = CatalogoWeb::where('id_producto', $idInt)->where('disponible', true)->first();

                if (!$item) {
                    return null;
                }

                // 1. Misma categoría
                $itemsCat = CatalogoWeb::where('disponible', true)
                    ->where('categoria', $item->categoria)
                    ->where('id_producto', '<>', $item->id_producto)
                    ->limit(4)
                    ->get();

                // 2. Si faltan para llegar a 4, buscar del mismo inventario
                if ($itemsCat->count() < 4) {
                    $needed = 4 - $itemsCat->count();
                    $excludeIds = $itemsCat->pluck('id_producto')->push($item->id_producto)->toArray();

                    $itemsInv = CatalogoWeb::where('disponible', true)
                        ->where('inventario', $item->inventario)
                        ->whereNotIn('id_producto', $excludeIds)
                        ->limit($needed)
                        ->get();

                    $itemsCat = $itemsCat->concat($itemsInv);
                }

                return CatalogoResource::collection($itemsCat)->resolve();
            });

            if ($items === null) {
                return response()->json([
                    'success' => false,
                    'message' => 'Producto no disponible o inexistente.'
                ], 404);
            }

            return response()->json([
                'success' => true,
                'data' => $items
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@relacionados: ' . $e->getMessage(), [
                'exception' => $e,
                'id_producto' => $id,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de catálogo no disponible en este momento.'
            ], 500);
        }
    }

    /**
     * 5.4 GET /categorias
     * List categories grouped by inventario (Optimizado sin N+1).
     */
    public function categorias()
    {
        try {
            $version = Cache::get('publico:version', 1);
            $cacheKey = 'publico:v' . $version . ':categorias';

            $data = Cache::remember($cacheKey, self::CACHE_TTL, function () {
                $inventarios = DB::table('inventarios')
                    ->where('activo', true)
                    ->select(['id_inventario', 'nombre', 'foto', 'descripcion'])
                    ->get();

                if ($inventarios->isEmpty()) {
                    return [];
                }

                $inventarioIds = $inventarios->pluck('id_inventario')->toArray();

                // Cargar todas las categorias asociadas a los inventarios en 1 sola consulta
                $todasCategorias = DB::table('categoria_inventarios')
                    ->whereIn('id_inventario', $inventarioIds)
                    ->where('activo', true)
                    ->select(['id_categoria', 'id_inventario', 'nombre'])
                    ->get()
                    ->groupBy('id_inventario');

                // Cargar conteos globales desde mv_catalogo_web en 1 sola consulta agrupada
                $conteos = DB::table('mv_catalogo_web')
                    ->where('disponible', true)
                    ->select('inventario', 'categoria', DB::raw('COUNT(*) as total'))
                    ->groupBy('inventario', 'categoria')
                    ->get()
                    ->keyBy(fn ($item) => $item->inventario . '|' . $item->categoria);

                return $inventarios->map(function ($inv) use ($todasCategorias, $conteos) {
                    $catsOfInv = $todasCategorias->get($inv->id_inventario, collect());

                    $categoriasData = $catsOfInv->map(function ($cat) use ($inv, $conteos) {
                        $key = $inv->nombre . '|' . $cat->nombre;
                        $total = isset($conteos[$key]) ? (int)$conteos[$key]->total : 0;

                        return [
                            'id_categoria' => (int)$cat->id_categoria,
                            'nombre' => $cat->nombre,
                            'total_productos' => $total,
                        ];
                    })->values()->toArray();

                    return [
                        'id_inventario' => (int)$inv->id_inventario,
                        'nombre' => $inv->nombre,
                        'foto' => $inv->foto,
                        'descripcion' => $inv->descripcion,
                        'categorias' => $categoriasData,
                    ];
                })->toArray();
            });

            return response()->json([
                'success' => true,
                'data' => $data
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@categorias: ' . $e->getMessage(), [
                'exception' => $e,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de categorías no disponible en este momento.'
            ], 500);
        }
    }

    /**
     * 5.5 GET /configuracion
     * Show whitelisted settings with instant on-demand cache invalidation.
     */
    public function configuracion()
    {
        try {
            $version = Cache::get('publico:config:version', 1);
            $cacheKey = 'publico:config:v' . $version . ':configuracion';

            $data = Cache::remember($cacheKey, self::CACHE_TTL, function () {
                $whitelist = [
                    'ciudad',
                    'direccion',
                    'ciudad',
                    'telefono',
                    'web',
                    'email',
                    'nit',
                    'horario_atencion',
                    'hora_apertura',
                    'hora_cierre',
                    'dias_atencion',
                    'atiende_sabado',
                    'atiende_domingo',
                    'instagram',
                    'facebook',
                    'tiktok',
                    'youtube',
                    'coordenadas',
                ];

                $config = DB::table('configuracion')
                    ->whereIn('clave', $whitelist)
                    ->select(['clave', 'valor'])
                    ->get();

                $res = [];
                foreach ($config as $row) {
                    $res[$row->clave] = $row->valor;
                }
                return $res;
            });

            return response()->json([
                'success' => true,
                'data' => $data
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@configuracion: ' . $e->getMessage(), [
                'exception' => $e,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de configuración no disponible en este momento.'
            ], 500);
        }
    }

    /**
     * 5.6 GET /novedades
     * Show latest items with Redis cache.
     */
    public function novedades(CatalogoFiltrosRequest $request)
    {
        try {
            $limiteInput = $request->query('limite');
            $limite = (is_numeric($limiteInput)) ? (int)$limiteInput : self::LIMITE_NOVEDADES_DEFAULT;
            if ($limite < 1) {
                $limite = self::LIMITE_NOVEDADES_DEFAULT;
            }
            if ($limite > self::LIMITE_NOVEDADES_MAX) {
                $limite = self::LIMITE_NOVEDADES_MAX;
            }

            $version = Cache::get('publico:version', 1);
            $cacheKey = 'publico:v' . $version . ':novedades:limite_' . $limite;

            $items = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($limite) {
                $results = CatalogoWeb::where('disponible', true)
                    ->orderBy('creado_en', 'desc')
                    ->limit($limite)
                    ->get();

                return CatalogoResource::collection($results)->resolve();
            });

            return response()->json([
                'success' => true,
                'data' => $items
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en CatalogoController@novedades: ' . $e->getMessage(), [
                'exception' => $e,
                'limite' => $request->query('limite'),
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'message' => 'Servicio de novedades no disponible en este momento.'
            ], 500);
        }
    }
}
