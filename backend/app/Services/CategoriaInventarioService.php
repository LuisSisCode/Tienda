<?php

namespace App\Services;

use App\Exceptions\CategoriaInventarioException;
use App\Models\CategoriaInventario;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CategoriaInventarioService
{
    public const CACHE_KEY_VERSION = 'admin:categorias_inventario:version';
    public const CACHE_TTL = 86400; // 24 horas
    private const MAX_PER_PAGE = 500;

    public static function invalidarCache(): void
    {
        $version = (int) Cache::get(self::CACHE_KEY_VERSION, 1);
        Cache::forever(self::CACHE_KEY_VERSION, $version + 1);

        $pubVersion = (int) Cache::get('publico:version', 1);
        Cache::forever('publico:version', $pubVersion + 1);
    }

    public function listar(array $filtros): LengthAwarePaginator
    {
        $version = Cache::get(self::CACHE_KEY_VERSION, 1);
        $cacheKey = 'admin:categorias_inventario:list_meta:' . md5(serialize($filtros)) . ":v{$version}";

        $allowedSorts = ['nombre', 'creado_en', 'actualizado_en'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'nombre';
        $sortDir = ($filtros['sort_dir'] ?? 'asc') === 'desc' ? 'desc' : 'asc';
        $perPage = max(1, min((int) ($filtros['per_page'] ?? 15), self::MAX_PER_PAGE));

        $cachedData = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($filtros, $sortBy, $sortDir, $perPage) {
            $query = CategoriaInventario::query();

            $activoFiltro = $filtros['activo'] ?? null;
            if ($activoFiltro === 'all') {
                // Sin filtro de activo
            } elseif ($activoFiltro !== null && $activoFiltro !== '') {
                $query->where('activo', filter_var($activoFiltro, FILTER_VALIDATE_BOOLEAN));
            } else {
                $query->activas();
            }

            if (!empty($filtros['id_inventario'])) {
                $query->where('id_inventario', (int) $filtros['id_inventario']);
            }

            if (!empty($filtros['buscar'])) {
                $term = $filtros['buscar'];
                $query->where(function ($q) use ($term) {
                    $q->where('nombre', 'ILIKE', "%{$term}%")
                      ->orWhere('descripcion', 'ILIKE', "%{$term}%");
                });
            }

            $paginator = $query->orderBy($sortBy, $sortDir)->paginate($perPage, ['id_categoria']);

            return [
                'ids'          => $paginator->pluck('id_categoria')->all(),
                'total'        => $paginator->total(),
                'per_page'     => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
            ];
        });

        $ids = $cachedData['ids'];
        $categorias = empty($ids)
            ? collect()
            : CategoriaInventario::with('inventario')
                ->whereIn('id_categoria', $ids)
                ->orderByRaw('array_position(?::int[], id_categoria)', ['{' . implode(',', $ids) . '}'])
                ->get();

        return new \Illuminate\Pagination\LengthAwarePaginator(
            $categorias,
            $cachedData['total'],
            $cachedData['per_page'],
            $cachedData['current_page'],
            ['path' => \Illuminate\Pagination\Paginator::resolveCurrentPath()]
        );
    }

    public function obtenerDetalle(CategoriaInventario $categoria): CategoriaInventario
    {
        return $categoria->loadMissing(['inventario', 'creador', 'actualizador']);
    }

    /**
     * @throws CategoriaInventarioException
     */
    public function crear(array $datos, ?int $creadoPor): CategoriaInventario
    {
        $datos['nombre'] = trim($datos['nombre']);
        $datos['descripcion'] = !empty($datos['descripcion']) ? trim($datos['descripcion']) : null;
        $datos['creado_por'] = $creadoPor;
        $datos['actualizado_por'] = $creadoPor;

        try {
            $categoria = DB::transaction(fn () => CategoriaInventario::create($datos));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new CategoriaInventarioException('Ya existe una categoría con este nombre en el inventario seleccionado.');
        }

        Log::info('Categoría de inventario creada', [
            'categoria_id'  => $categoria->id_categoria,
            'nombre'        => $categoria->nombre,
            'id_inventario' => $categoria->id_inventario,
            'creado_por'    => $creadoPor,
        ]);

        return $categoria->load('inventario');
    }

    /**
     * @throws CategoriaInventarioException
     */
    public function actualizar(CategoriaInventario $categoria, array $datos, ?int $actualizadoPor): CategoriaInventario
    {
        $campos = ['actualizado_por' => $actualizadoPor];

        if (array_key_exists('id_inventario', $datos) && $datos['id_inventario'] !== null) {
            $campos['id_inventario'] = $datos['id_inventario'];
        }

        if (array_key_exists('nombre', $datos) && $datos['nombre'] !== null) {
            $campos['nombre'] = trim($datos['nombre']);
        }

        if (array_key_exists('descripcion', $datos)) {
            $campos['descripcion'] = !empty($datos['descripcion']) ? trim($datos['descripcion']) : null;
        }

        try {
            DB::transaction(fn () => $categoria->update($campos));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new CategoriaInventarioException('Ya existe otra categoría con este nombre en el inventario seleccionado.');
        }

        Log::info('Categoría de inventario actualizada', [
            'categoria_id'    => $categoria->id_categoria,
            'campos_editados' => array_keys($campos),
            'actualizado_por' => $actualizadoPor,
        ]);

        return $categoria->fresh()->load(['inventario', 'creador', 'actualizador']);
    }

    /**
     * Desactiva lógicamente una categoría de inventario (activo = false).
     */
    public function eliminar(CategoriaInventario $categoria, ?int $eliminadoPor): void
    {
        DB::transaction(function () use ($categoria, $eliminadoPor) {
            $categoria->update(['activo' => false, 'actualizado_por' => $eliminadoPor]);
        });

        self::invalidarCache();

        Log::info('Categoría de inventario desactivada lógicamente', [
            'categoria_id'   => $categoria->id_categoria,
            'nombre'         => $categoria->nombre,
            'desactivado_por' => $eliminadoPor,
        ]);
    }

    /**
     * Reactiva lógicamente una categoría de inventario (activo = true).
     */
    public function activar(CategoriaInventario $categoria, ?int $activadoPor): void
    {
        DB::transaction(function () use ($categoria, $activadoPor) {
            $categoria->update(['activo' => true, 'actualizado_por' => $activadoPor]);
        });

        self::invalidarCache();

        Log::info('Categoría de inventario reactivada lógicamente', [
            'categoria_id'  => $categoria->id_categoria,
            'nombre'        => $categoria->nombre,
            'reactivado_por' => $activadoPor,
        ]);
    }
}