<?php

namespace App\Services;

use App\Exceptions\CodigoBarrasGenerationException;
use App\Exceptions\ProductoException;
use App\Models\Producto;
use App\Models\Talla;
use App\Models\Color;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Storage;
use Intervention\Image\ImageManager;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Encoders\WebpEncoder;

/**
 * Service Layer para el módulo de Productos.
 *
 * Centraliza TODA la lógica de negocio:
 *   - Creación con registro de auditoría (creado_por / actualizado_por)
 *   - Actualización parcial con normalización de datos
 *   - Eliminación con validaciones de integridad referencial
 *   - Listado con filtros, ordenamiento y paginación
 *
 * El controlador SOLO coordina la petición HTTP y delega aquí.
 */
class ProductoService
{
    public const CACHE_KEY_VERSION = 'admin:productos:version';
    public const CACHE_TTL = 86400; // 24 horas (se invalida automáticamente ante cualquier cambio)

    public function __construct(
        private readonly ImageOptimizerService $imageOptimizerService
    ) {}

    /**
     * Invalida atómicamente la caché del módulo de productos / inventario.
     * Compatible 100% con Redis, Memcached, File y Database.
     */
    public static function invalidarCache(): void
    {
        $version = (int) Cache::get(self::CACHE_KEY_VERSION, 1);
        Cache::forever(self::CACHE_KEY_VERSION, $version + 1);

        $pubVersion = (int) Cache::get('publico:version', 1);
        Cache::forever('publico:version', $pubVersion + 1);
    }

    /**
     * Relaciones estándar para el detalle completo de un producto.
     * Centralizadas aquí para que el controlador nunca las repita.
     */
    public const RELACIONES_DETALLE = [
        'categoria',
        'marca',
        'creador',
        'actualizador',
        'variantes',
        'variantes.tallaRelacion',
        'variantes.colorRelacion',
        'piezasUnicas',
        'piezasUnicas.tallaRelacion',
        'piezasUnicas.colorRelacion',
        'fotos',
    ];

    /**
     * Relaciones ligeras para el listado index.
     */
    public const RELACIONES_INDEX = [
        'categoria',
        'marca',
        'creador',
        'variantes',
        'variantes.tallaRelacion',
        'variantes.colorRelacion',
        'piezasUnicas',
        'piezasUnicas.tallaRelacion',
        'piezasUnicas.colorRelacion',
        'fotos',
    ];

    /**
     * Lista productos con filtros validados, ordenamiento seguro y paginación acotada.
     * Implementa caché de alta velocidad versionada con Redis/Cache Store.
     *
     * @param array<string, mixed> $filtros
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $version = Cache::get(self::CACHE_KEY_VERSION, 1);
        $cacheKey = 'admin:productos:list_meta:' . md5(serialize($filtros)) . ":v{$version}";

        $allowedSorts = ['nombre_p', 'precio_venta_base', 'precio_alquiler_base', 'creado_en', 'activo'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'creado_en';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';
        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), 100));

        $cachedData = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($filtros, $sortBy, $sortDir, $perPage) {
            $query = Producto::query();

            if (! empty($filtros['buscar'])) {
                $rawTerm = trim($filtros['buscar']);
                $words = array_values(array_filter(preg_split('/\s+/', strtolower($rawTerm))));

                $query->where(function ($q) use ($words, $rawTerm) {
                    if (! empty($words)) {
                        $q->where(function ($qw) use ($words) {
                            foreach ($words as $word) {
                                $escapedWord = addcslashes($word, '%_\\');
                                $qw->where(function ($subQ) use ($word) {
                                    $regex = '(^|\\s)' . preg_quote($word, '/');
                                    $subQ->whereRaw('nombre_p ~* ?', [$regex])
                                         ->orWhereRaw('COALESCE(descripcion, \'\') ~* ?', [$regex]);
                                });
                            }
                        });
                    }

                    // Coincidencia por código de barras de producto o variante / pieza
                    $codeTerm = strtolower($rawTerm);
                    $escapedCode = addcslashes($codeTerm, '%_\\');
                    $q->orWhereRaw('LOWER(codigo_barras) LIKE ?', ["%{$escapedCode}%"])
                      ->orWhereHas('variantes', function ($qv) use ($escapedCode) {
                          $qv->whereRaw('LOWER(codigo_barra) LIKE ?', ["%{$escapedCode}%"]);
                      })
                      ->orWhereHas('piezasUnicas', function ($qp) use ($escapedCode) {
                          $qp->whereRaw('LOWER(codigo_barra) LIKE ?', ["%{$escapedCode}%"]);
                      });
                });
            }

            if (! empty($filtros['id_categoria']) && is_numeric($filtros['id_categoria'])) {
                $query->where('id_categoria', (int) $filtros['id_categoria']);
            } elseif (! empty($filtros['id_inventario']) && is_numeric($filtros['id_inventario'])) {
                $query->whereHas('categoria', function ($qc) use ($filtros) {
                    $qc->where('id_inventario', (int) $filtros['id_inventario']);
                });
            }

            if (! empty($filtros['id_marca']) && is_numeric($filtros['id_marca'])) {
                $query->where('id_marca', (int) $filtros['id_marca']);
            }

            if (! empty($filtros['tipo_manejo'])) {
                $query->where('tipo_manejo', $filtros['tipo_manejo']);
            }

            if (array_key_exists('activo', $filtros) && $filtros['activo'] !== null && $filtros['activo'] !== '' && $filtros['activo'] !== 'all') {
                $query->where('activo', (bool) $filtros['activo']);
            } elseif (! array_key_exists('activo', $filtros) || $filtros['activo'] === null || $filtros['activo'] === '') {
                // Por defecto en el inventario, omitir productos eliminados lógicamente (activo = false)
                $query->where('activo', true);
            }

            if (array_key_exists('permite_alquiler', $filtros) && $filtros['permite_alquiler'] !== null && $filtros['permite_alquiler'] !== '') {
                $query->where('permite_alquiler', (bool) $filtros['permite_alquiler']);
            }

            $paginator = $query->orderBy($sortBy, $sortDir)->paginate($perPage, ['id_producto']);

            return [
                'ids'          => $paginator->pluck('id_producto')->all(),
                'total'        => $paginator->total(),
                'per_page'     => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
            ];
        });

        $ids = $cachedData['ids'];
        $productos = empty($ids)
            ? collect()
            : Producto::with(self::RELACIONES_INDEX)
                ->whereIn('id_producto', $ids)
                ->orderByRaw('array_position(?::int[], id_producto)', ['{' . implode(',', $ids) . '}'])
                ->get();

        return new \Illuminate\Pagination\LengthAwarePaginator(
            $productos,
            $cachedData['total'],
            $cachedData['per_page'],
            $cachedData['current_page'],
            ['path' => \Illuminate\Pagination\Paginator::resolveCurrentPath()]
        );
    }

    /**
     * Obtiene un producto con todas sus relaciones para mostrar el detalle.
     */
    public function obtenerDetalle(Producto $producto): Producto
    {
        return $producto->loadMissing(self::RELACIONES_DETALLE);
    }

    /**
     * Genera un código de barras único en formato Code128 para un producto.
     * Formato estándar: G + 8 dígitos numéricos (ej. G00000001).
     */
    public function generarCodigoBarrasUnico(int $idCategoria = 0): string
    {
        return BarcodeService::generarCodigoBarrasUnico();
    }

    /**
     * Crea un nuevo producto dentro de una transacción atómica.
     * Registra automáticamente el usuario creador en auditoría.
     * Reintenta hasta 5 veces en caso de colisión de código de barras UNIQUE.
     *
     * @param array<string, mixed> $datos     Datos validados de StoreProductoRequest
     * @param int                  $idUsuario
     * @throws CodigoBarrasGenerationException Si se agotan los reintentos
     * @throws ProductoException
     */
    public function crearProducto(array $datos, int $idUsuario): Producto
    {
        $permiteAlquiler = (bool) ($datos['permite_alquiler'] ?? false);
        $maxIntentos = 5;
        $intento = 0;

        while ($intento < $maxIntentos) {
            $intento++;

            try {
                return DB::transaction(function () use ($datos, $idUsuario, $permiteAlquiler): Producto {
                    $codigoBarras = $this->generarCodigoBarrasUnico((int) $datos['id_categoria']);

                    $producto = Producto::create([
                        'id_categoria'         => $datos['id_categoria'],
                        'nombre_p'             => trim($datos['nombre_p']),
                        'descripcion'          => isset($datos['descripcion']) ? trim($datos['descripcion']) : null,
                        'codigo_barras'        => $codigoBarras,
                        'id_marca'             => $datos['id_marca'] ?? null,
                        'tipo_manejo'          => $datos['tipo_manejo'],
                        'permite_alquiler'     => $permiteAlquiler,
                        'precio_compra'        => $datos['precio_compra'] ?? null,
                        'precio_venta_base'    => $datos['precio_venta_base'],
                        'precio_alquiler_base' => $permiteAlquiler ? ($datos['precio_alquiler_base'] ?? null) : null,
                        'stock_minimo'         => $datos['tipo_manejo'] === 'pieza_unica' ? null : (int) ($datos['stock_minimo'] ?? 2),
                        'activo'               => (bool) ($datos['activo'] ?? true),
                        'creado_por'           => $idUsuario,
                        'actualizado_por'      => $idUsuario,
                    ]);

                    // Procesar y subir imágenes del producto usando ImageOptimizerService
                    $fotoCampos = [
                        'foto_frente'  => 'frente',
                        'foto_atras'   => 'atras',
                        'foto_costado' => 'costado',
                        'foto_detalle' => 'detalle',
                    ];

                    foreach ($fotoCampos as $campo => $tipo) {
                        if (isset($datos[$campo]) && $datos[$campo] instanceof \Illuminate\Http\UploadedFile) {
                            if (!$datos[$campo]->isValid()) {
                                throw new ProductoException("La imagen del campo '{$tipo}' es inválida, está dañada o supera el límite de subida de PHP.");
                            }
                            
                            try {
                                $url = $this->imageOptimizerService->subirImagenProducto(
                                    $datos[$campo],
                                    $producto->id_producto,
                                    $tipo
                                );
                                
                                // Registrar en fotos_producto
                                $producto->fotos()->create([
                                    'url'          => $url,
                                    'tipo_foto'    => $tipo,
                                    'es_principal' => ($tipo === 'frente'),
                                    'orden'        => ($tipo === 'frente') ? 0 : 1,
                                ]);
                            } catch (\Exception $e) {
                                Log::error("Error procesando imagen {$tipo}: " . $e->getMessage());
                                throw new ProductoException("Error al procesar la imagen del campo '{$tipo}': " . $e->getMessage());
                            }
                        }
                    }

                    // Registrar variantes masivas en la misma transacción (tipo_manejo === 'stock')
                    if (!empty($datos['variantes']) && is_array($datos['variantes']) && $producto->tipo_manejo === \App\Enums\TipoManejoProducto::STOCK) {
                        $varianteService = app(\App\Services\VarianteService::class);
                        foreach ($datos['variantes'] as $varData) {
                            $varData['id_producto'] = $producto->id_producto;
                            $varianteService->crearVariante($varData, $idUsuario);
                        }
                    }

                    // Registrar piezas únicas masivas en la misma transacción (tipo_manejo === 'pieza_unica')
                    if (!empty($datos['piezas']) && is_array($datos['piezas']) && $producto->tipo_manejo === \App\Enums\TipoManejoProducto::PIEZA_UNICA) {
                        $piezaService = app(\App\Services\PiezaUnicaService::class);
                        foreach ($datos['piezas'] as $pieceData) {
                            $pieceData['id_producto'] = $producto->id_producto;
                            $piezaService->registrarPieza($pieceData, $idUsuario);
                        }
                    }

                    Log::info('Producto creado con marca e imágenes', [
                        'producto_id'   => $producto->id_producto,
                        'nombre'        => $producto->nombre_p,
                        'codigo_barras' => $producto->codigo_barras,
                        'tipo_manejo'   => $producto->tipo_manejo?->value,
                        'creado_por'    => $idUsuario,
                    ]);

                    DB::afterCommit(function () {
                        self::invalidarCache();
                    });
                    return $producto->load(self::RELACIONES_DETALLE);
                });
            } catch (\Illuminate\Database\QueryException $e) {
                $msg = strtolower($e->getMessage());
                $isBarcodeCollision = ($e->getCode() === '23505' || str_contains($msg, '23505') || str_contains($msg, 'unique'))
                    && (str_contains($msg, 'codigo_barra') || str_contains($msg, 'codigo_barras'));

                if ($isBarcodeCollision) {
                    Log::warning("Colisión detectada en código de barras auto-generado (intento {$intento}/{$maxIntentos}). Reintentando...");
                    if ($intento >= $maxIntentos) {
                        throw new CodigoBarrasGenerationException();
                    }
                    continue;
                }

                throw $e;
            }
        }

        throw new CodigoBarrasGenerationException();
    }

    /**
     * Actualiza parcialmente un producto.
     * Solo sobrescribe los campos que vienen en $datos (patch semántico).
     *
     * @param array<string, mixed> $datos     Datos validados de UpdateProductoRequest
     * @param int                  $idUsuario
     */
    public function actualizarProducto(Producto $producto, array $datos, int $idUsuario): Producto
    {
        return DB::transaction(function () use ($producto, $datos, $idUsuario): Producto {
            $cambios = ['actualizado_por' => $idUsuario];
            $tipoManejoFinal = $datos['tipo_manejo'] ?? ($producto->tipo_manejo?->value ?? $producto->tipo_manejo);

            if (array_key_exists('id_categoria', $datos)) {
                $cambios['id_categoria'] = $datos['id_categoria'];
            }
            if (array_key_exists('nombre_p', $datos)) {
                $cambios['nombre_p'] = trim($datos['nombre_p']);
            }
            if (array_key_exists('descripcion', $datos)) {
                $cambios['descripcion'] = $datos['descripcion'] !== null ? trim($datos['descripcion']) : null;
            }
            if (array_key_exists('id_marca', $datos)) {
                $cambios['id_marca'] = $datos['id_marca'];
            }
            if (array_key_exists('tipo_manejo', $datos)) {
                $nuevoTipo  = (string) $datos['tipo_manejo'];
                $tipoActual = $producto->tipo_manejo instanceof \BackedEnum
                    ? $producto->tipo_manejo->value
                    : (string) $producto->tipo_manejo;

                // Si el tipo cambió, archivar el inventario del tipo anterior en lugar de bloquear
                if ($nuevoTipo !== $tipoActual) {
                    if ($nuevoTipo === 'pieza_unica') {
                        // Desactivar todas las variantes existentes
                        $producto->variantes()->update(['activo' => false]);
                    } elseif ($nuevoTipo === 'stock') {
                        // Archivar todas las piezas únicas disponibles (poner en estado 'baja')
                        $producto->piezasUnicas()
                            ->whereIn('estado', ['disponible', 'en_mantenimiento'])
                            ->update(['estado' => 'baja']);
                    }
                }
                $cambios['tipo_manejo'] = $nuevoTipo;
                $tipoManejoFinal = $nuevoTipo;
            }
            if (array_key_exists('permite_alquiler', $datos)) {
                $nuevoPermiteAlquiler        = (bool) $datos['permite_alquiler'];
                $cambios['permite_alquiler'] = $nuevoPermiteAlquiler;
                // Si se desactiva el alquiler → limpiar el precio de alquiler
                if (! $nuevoPermiteAlquiler) {
                    $cambios['precio_alquiler_base'] = null;
                }
            }
            if (array_key_exists('precio_compra', $datos)) {
                $usuarioMod = Usuario::find($idUsuario);
                if ($usuarioMod?->can('verCostos', Producto::class)) {
                    $cambios['precio_compra'] = $datos['precio_compra'];
                }
            }
            if (array_key_exists('precio_venta_base', $datos)) {
                $cambios['precio_venta_base'] = $datos['precio_venta_base'];
            }
            if (array_key_exists('precio_alquiler_base', $datos) && ! isset($cambios['precio_alquiler_base'])) {
                $cambios['precio_alquiler_base'] = $datos['precio_alquiler_base'];
            }
            if ($tipoManejoFinal === 'pieza_unica') {
                $cambios['stock_minimo'] = null;
            } elseif (array_key_exists('stock_minimo', $datos)) {
                $cambios['stock_minimo'] = $datos['stock_minimo'];
            }
            if (array_key_exists('activo', $datos)) {
                $cambios['activo'] = (bool) $datos['activo'];
            }

            $producto->update($cambios);

            // Procesar actualización/reemplazo de imágenes si se adjuntan
            $fotoCampos = [
                'foto_frente'  => 'frente',
                'foto_atras'   => 'atras',
                'foto_costado' => 'costado',
                'foto_detalle' => 'detalle',
            ];

            foreach ($fotoCampos as $campo => $tipo) {
                $flagEliminar = "eliminar_{$campo}";
                $solicitaEliminacion = (
                    $tipo !== 'frente' &&
                    (
                        (! empty($datos[$flagEliminar]) && ($datos[$flagEliminar] === true || $datos[$flagEliminar] === '1' || $datos[$flagEliminar] === 1 || $datos[$flagEliminar] === 'true')) ||
                        (array_key_exists($campo, $datos) && ($datos[$campo] === null || $datos[$campo] === '' || $datos[$campo] === 'null' || $datos[$campo] === 'delete'))
                    )
                );

                if (isset($datos[$campo]) && $datos[$campo] instanceof \Illuminate\Http\UploadedFile) {
                    if ($datos[$campo]->isValid()) {
                        $url = $this->imageOptimizerService->subirImagenProducto(
                            $datos[$campo],
                            $producto->id_producto,
                            $tipo
                        );

                        // Si ya existía foto para este tipo, actualizar la URL, sino crear
                        $fotoExistente = $producto->fotos()->where('tipo_foto', $tipo)->first();
                        if ($fotoExistente) {
                            if ($fotoExistente->url !== $url) {
                                $this->imageOptimizerService->eliminarArchivoPorUrl($fotoExistente->url);
                            }
                            $fotoExistente->update(['url' => $url]);
                        } else {
                            $producto->fotos()->create([
                                'url'          => $url,
                                'tipo_foto'    => $tipo,
                                'es_principal' => ($tipo === 'frente'),
                                'orden'        => ($tipo === 'frente') ? 0 : 1,
                            ]);
                        }
                    }
                } elseif ($solicitaEliminacion) {
                    // Eliminación de foto en R2 y DB
                    $fotoExistente = $producto->fotos()->where('tipo_foto', $tipo)->first();
                    if ($fotoExistente) {
                        $this->imageOptimizerService->eliminarArchivoPorUrl($fotoExistente->url);
                        $fotoExistente->delete();
                    }
                }
            }

            // Sincronizar variantes atómicamente si vienen en los datos y el tipo final es 'stock'
            if ($tipoManejoFinal === 'stock' && array_key_exists('variantes', $datos) && is_array($datos['variantes'])) {
                $idsVariantesConservadas = [];

                foreach ($datos['variantes'] as $vData) {
                    $idTalla = ! empty($vData['id_talla']) ? (int) $vData['id_talla'] : null;
                    $idColor = ! empty($vData['id_color']) ? (int) $vData['id_color'] : null;

                    if (! $idTalla && ! empty($vData['talla'])) {
                        $tallaModel = Talla::whereRaw('lower(trim(valor)) = ?', [strtolower(trim($vData['talla']))])->first();
                        $idTalla = $tallaModel?->id_talla;
                    }

                    if (! $idColor && ! empty($vData['color']) && strtolower(trim($vData['color'])) !== 'color único' && strtolower(trim($vData['color'])) !== 'color unico') {
                        $colorModel = Color::whereRaw('lower(trim(nombre)) = ?', [strtolower(trim($vData['color']))])->first();
                        $idColor = $colorModel?->id_color;
                    }

                    $stockActual = isset($vData['stock_actual']) ? max(0, (int) $vData['stock_actual']) : 1;
                    $precioVenta = isset($vData['precio_venta']) && $vData['precio_venta'] !== '' && $vData['precio_venta'] !== null
                        ? (float) $vData['precio_venta']
                        : ($producto->precio_venta_base ? (float) $producto->precio_venta_base : null);
                    $activo = isset($vData['activo']) ? (bool) $vData['activo'] : true;

                    $variante = null;
                    if (! empty($vData['id_variante'])) {
                        $variante = $producto->variantes()->where('id_variante', $vData['id_variante'])->first();
                    }

                    if (! $variante && ($idTalla || $idColor)) {
                        $queryVar = $producto->variantes();
                        if ($idTalla) {
                            $queryVar->where('id_talla', $idTalla);
                        } else {
                            $queryVar->whereNull('id_talla');
                        }
                        if ($idColor) {
                            $queryVar->where('id_color', $idColor);
                        } else {
                            $queryVar->whereNull('id_color');
                        }
                        $variante = $queryVar->first();
                    }

                    if ($variante) {
                        $variante->update([
                            'id_talla'     => $idTalla ?? $variante->id_talla,
                            'id_color'     => $idColor ?? $variante->id_color,
                            'stock_actual' => $stockActual,
                            'precio_venta' => $precioVenta ?? $variante->precio_venta,
                            'activo'       => $activo,
                        ]);
                        $idsVariantesConservadas[] = $variante->id_variante;
                    } else {
                        $nuevoCodigo = BarcodeService::generarCodigoBarrasUnico();
                        $nuevaVariante = $producto->variantes()->create([
                            'id_talla'     => $idTalla,
                            'id_color'     => $idColor,
                            'codigo_barra' => $nuevoCodigo,
                            'stock_actual' => $stockActual,
                            'precio_venta' => $precioVenta,
                            'activo'       => $activo,
                        ]);
                        $idsVariantesConservadas[] = $nuevaVariante->id_variante;
                    }
                }

                // Desactivar variantes existentes del producto que no se incluyeron en la lista
                if (! empty($idsVariantesConservadas)) {
                    $producto->variantes()
                        ->whereNotIn('id_variante', $idsVariantesConservadas)
                        ->update(['activo' => false]);
                }
            }

            Log::info('Producto actualizado', [
                'producto_id'     => $producto->id_producto,
                'campos_editados' => array_keys($cambios),
                'actualizado_por' => $idUsuario,
            ]);

            DB::afterCommit(function () {
                self::invalidarCache();
            });
            return $producto->fresh()->load(self::RELACIONES_DETALLE);
        });
    }

    /**
     * Elimina un producto verificando restricciones de integridad referencial.
     * Elimina también las fotos asociadas antes de eliminar el producto.
     *
     * No se puede eliminar si tiene variantes o piezas únicas registradas.
     * La alternativa recomendada siempre es desactivar con activo=false.
     *
     * @throws ProductoException
     */
    /**
     * Elimina lógicamente un producto (desactivándolo con activo = false)
     * para preservar la integridad de datos históricos y relaciones.
     */
    public function eliminarProducto(Producto $producto, int $idUsuario): void
    {
        DB::transaction(function () use ($producto, $idUsuario): void {
            $productoId = $producto->id_producto;
            $nombre     = $producto->nombre_p;

            // Borrado lógico: se desactiva el producto sin destruir registros de stock u operaciones pasadas
            $producto->update(['activo' => false]);

            DB::afterCommit(function () {
                self::invalidarCache();
            });

            Log::info('Producto eliminado', [
                'producto_id'     => $productoId,
                'nombre'          => $nombre,
                'desactivado_por' => $idUsuario,
            ]);
        });
    }

    /**
     * Reactiva lógicamente un producto (activo = true).
     */
    public function activarProducto(Producto $producto, int $idUsuario): void
    {
        DB::transaction(function () use ($producto, $idUsuario): void {
            $producto->update(['activo' => true, 'actualizado_por' => $idUsuario]);
            DB::afterCommit(function () {
                self::invalidarCache();
            });

            Log::info('Producto reactivado', [
                'producto_id'    => $producto->id_producto,
                'nombre'         => $producto->nombre_p,
                'reactivado_por' => $idUsuario,
            ]);
        });
    }

    /**
     * Busca un producto por coincidencia exacta de código de barras.
     * Busca en productos.codigo_barras, o en variantes/piezas_unicas.
     *
     * @throws ProductoException Si el producto no existe
     */
    public function buscarPorCodigo(string $codigo): Producto
    {
        $codigoTrimmed = strtoupper(trim($codigo));

        if (empty($codigoTrimmed)) {
            throw new ProductoException('Debe proporcionar un código de barras válido.');
        }

        $version = Cache::get(self::CACHE_KEY_VERSION, 1);
        $cacheKey = "admin:productos:barcode_id:{$codigoTrimmed}:v{$version}";

        $productoId = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($codigoTrimmed) {
            // 1. Coincidencia exacta
            $id = Producto::where('codigo_barras', $codigoTrimmed)->value('id_producto');

            if (! $id) {
                $id = \App\Models\VarianteProducto::where('codigo_barra', $codigoTrimmed)->value('id_producto');
            }

            if (! $id) {
                $id = \App\Models\PiezaUnica::where('codigo_barra', $codigoTrimmed)->value('id_producto');
            }

            // 2. Coincidencia por formato estandarizado P + 12 dígitos si ingresan solo números o código corto
            if (! $id) {
                $digits = preg_replace('/\D/', '', $codigoTrimmed);
                if (! empty($digits)) {
                    $padded = sprintf('P%012d', (int) ltrim($digits, '0'));
                    $id = Producto::where('codigo_barras', $padded)->value('id_producto');
                    if (! $id) {
                        $id = \App\Models\VarianteProducto::where('codigo_barra', $padded)->value('id_producto');
                    }
                    if (! $id) {
                        $id = \App\Models\PiezaUnica::where('codigo_barra', $padded)->value('id_producto');
                    }
                }
            }

            // 3. Fallback por ID primario directo de producto
            if (! $id && is_numeric($codigoTrimmed)) {
                $id = Producto::where('id_producto', (int) $codigoTrimmed)->value('id_producto');
            }

            return $id;
        });

        if (! $productoId) {
            throw new ProductoException("Producto no encontrado para el código de barras '{$codigoTrimmed}'.");
        }

        $producto = Producto::with(self::RELACIONES_DETALLE)->find($productoId);

        if (! $producto) {
            throw new ProductoException("Producto no encontrado para el código de barras '{$codigoTrimmed}'.");
        }

        return $producto;
    }

    /**
     * Genera la imagen PNG del código de barras (Code128) para un producto.
     */
    public function generarImagenCodigoBarras(Producto $producto): string
    {
        $codigo = $producto->codigo_barras;
        if (empty($codigo)) {
            $codigo = $this->generarCodigoBarrasUnico($producto->id_categoria);
            $producto->update(['codigo_barras' => $codigo]);
        }

        $generator = new \Picqer\Barcode\BarcodeGeneratorPNG();
        return $generator->getBarcode($codigo, $generator::TYPE_CODE_128, 2, 60);
    }
}
