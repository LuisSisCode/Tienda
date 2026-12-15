<?php

namespace App\Services;

use App\Exceptions\InventarioException;
use App\Models\Inventario;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class InventarioService
{
    public const CACHE_KEY_VERSION = 'admin:inventarios:version';
    public const CACHE_TTL = 86400; // 24 horas

    public function __construct(
        private readonly ImageOptimizerService $imageOptimizerService
    ) {}

    public static function invalidarCache(): void
    {
        $version = (int) Cache::get(self::CACHE_KEY_VERSION, 1);
        Cache::forever(self::CACHE_KEY_VERSION, $version + 1);

        $pubVersion = (int) Cache::get('publico:version', 1);
        Cache::forever('publico:version', $pubVersion + 1);
    }

    public function listar(?string $activo, ?string $buscar): Collection
    {
        $version = Cache::get(self::CACHE_KEY_VERSION, 1);
        $cacheKey = 'admin:inventarios:list_ids:' . md5("{$activo}_{$buscar}") . ":v{$version}";

        $ids = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($activo, $buscar) {
            $query = Inventario::query();

            // Si activo === 'all', no filtrar por activo (retornar tanto activos como inactivos)
            if ($activo === 'all') {
                // Sin filtro de activo
            } elseif ($activo !== null && $activo !== '') {
                $query->where('activo', filter_var($activo, FILTER_VALIDATE_BOOLEAN));
            } else {
                $query->where('activo', true);
            }

            if (!empty($buscar)) {
                $term = strtolower(trim($buscar));
                $query->where(function ($q) use ($term) {
                    $q->whereRaw('LOWER(nombre) LIKE ?', ["%{$term}%"])
                      ->orWhereRaw('LOWER(descripcion) LIKE ?', ["%{$term}%"]);
                });
            }

            return $query->orderBy('nombre', 'asc')->limit(500)->pluck('id_inventario')->all();
        });

        if (empty($ids)) {
            return new Collection();
        }

        return Inventario::whereIn('id_inventario', $ids)
            ->orderByRaw('array_position(?::int[], id_inventario)', ['{' . implode(',', $ids) . '}'])
            ->get();
    }

    public function obtenerDetalle(Inventario $inventario): Inventario
    {
        return $inventario->loadMissing(['categorias' => function ($q) {
            $q->orderBy('nombre', 'asc');
        }]);
    }

    /**
     * @throws InventarioException
     */
    public function crear(array $datos, ?int $creadoPor): Inventario
    {
        $datos['nombre'] = trim($datos['nombre']);
        $datos['descripcion'] = !empty($datos['descripcion']) ? trim($datos['descripcion']) : null;
        $datos['activo'] = $datos['activo'] ?? true;

        $fotoFile = null;
        if (isset($datos['foto'])) {
            $fotoVal = is_array($datos['foto']) ? reset($datos['foto']) : $datos['foto'];
            if ($fotoVal instanceof \Illuminate\Http\UploadedFile) {
                $fotoFile = $fotoVal;
                unset($datos['foto']);
            } else {
                $datos['foto'] = (is_string($fotoVal) && !empty($fotoVal)) ? trim($fotoVal) : null;
            }
        }

        try {
            $inventario = DB::transaction(function () use ($datos, $fotoFile) {
                $inv = Inventario::create($datos);

                if ($fotoFile) {
                    $fotoUrl = $this->imageOptimizerService->subirImagenCategoria(
                        $fotoFile,
                        $inv->id_inventario,
                        $inv->nombre
                    );
                    $inv->update(['foto' => $fotoUrl]);
                }

                return $inv;
            });
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new InventarioException('Ya existe un inventario con este nombre.');
        }

        Log::info('Inventario creado', [
            'inventario_id' => $inventario->id_inventario,
            'nombre'        => $inventario->nombre,
            'creado_por'    => $creadoPor,
        ]);

        return $inventario;
    }

    /**
     * @throws InventarioException
     */
    public function actualizar(Inventario $inventario, array $datos, ?int $actualizadoPor): Inventario
    {
        $campos = [];

        if (array_key_exists('nombre', $datos) && $datos['nombre'] !== null) {
            $campos['nombre'] = trim($datos['nombre']);
        }

        if (array_key_exists('descripcion', $datos)) {
            $campos['descripcion'] = !empty($datos['descripcion']) ? trim($datos['descripcion']) : null;
        }

        if (array_key_exists('foto', $datos)) {
            $fotoVal = is_array($datos['foto']) ? reset($datos['foto']) : $datos['foto'];
            if ($fotoVal instanceof \Illuminate\Http\UploadedFile) {
                try {
                    $nombreFinal = $campos['nombre'] ?? $inventario->nombre;
                    $campos['foto'] = $this->imageOptimizerService->subirImagenCategoria(
                        $fotoVal,
                        $inventario->id_inventario,
                        $nombreFinal,
                        $inventario->foto
                    );
                } catch (\Exception $e) {
                    Log::error("Error processing updated category image: " . $e->getMessage());
                    throw new InventarioException("Error al procesar la imagen: " . $e->getMessage());
                }
            } elseif (is_string($fotoVal) && !empty($fotoVal)) {
                $campos['foto'] = trim($fotoVal);
            } elseif ($fotoVal === '' || $fotoVal === null) {
                if ($inventario->foto) {
                    $this->imageOptimizerService->eliminarArchivoPorUrl($inventario->foto);
                }
                $campos['foto'] = null;
            }
        }

        if (array_key_exists('activo', $datos)) {
            $campos['activo'] = $datos['activo'];
        }

        try {
            DB::transaction(fn () => $inventario->update($campos));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new InventarioException('Ya existe otro inventario con este nombre.');
        }

        Log::info('Inventario actualizado', [
            'inventario_id'   => $inventario->id_inventario,
            'campos_editados' => array_keys($campos),
            'actualizado_por' => $actualizadoPor,
        ]);

        return $inventario->fresh();
    }

    /**
     * Desactiva lógicamente un inventario (activo = false).
     */
    public function eliminar(Inventario $inventario, ?int $eliminadoPor): void
    {
        DB::transaction(function () use ($inventario) {
            $inventario->update(['activo' => false]);
        });

        self::invalidarCache();

        Log::info('Inventario desactivado lógicamente', [
            'inventario_id'  => $inventario->id_inventario,
            'nombre'         => $inventario->nombre,
            'desactivado_por' => $eliminadoPor,
        ]);
    }

    /**
     * Reactiva lógicamente un inventario (activo = true).
     */
    public function activar(Inventario $inventario, ?int $activadoPor): void
    {
        DB::transaction(function () use ($inventario) {
            $inventario->update(['activo' => true]);
        });

        self::invalidarCache();

        Log::info('Inventario reactivado lógicamente', [
            'inventario_id' => $inventario->id_inventario,
            'nombre'        => $inventario->nombre,
            'reactivado_por' => $activadoPor,
        ]);
    }
}