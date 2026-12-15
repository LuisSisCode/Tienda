<?php

namespace App\Services;

use App\Enums\TipoManejoProducto;
use App\Exceptions\VarianteException;
use App\Models\Color;
use App\Models\Producto;
use App\Models\Talla;
use App\Models\VarianteProducto;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Service Layer para el módulo de Variantes de Producto.
 *
 * Centraliza TODA la lógica de negocio relacionada con variantes:
 * - Reglas de dominio (tipo de producto, estado activo)
 * - Transformación/normalización de datos
 * - Gestión de transacciones
 * - Operaciones de persistencia
 *
 * El controlador SOLO coordina la petición HTTP y delega aquí.
 */
class VarianteService
{
    /**
     * Relaciones estándar para mostrar una variante completa.
     * Centralizado para que el controlador nunca las repita.
     */
    public const RELACIONES_COMPLETAS = ['producto', 'fotos', 'tallaRelacion', 'colorRelacion'];

    /**
     * Lista variantes con filtros y paginación.
     *
     * @param array<string, mixed> $filtros Datos validados de IndexVarianteRequest
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $query = VarianteProducto::with(['producto', 'tallaRelacion', 'colorRelacion']);

        if (! empty($filtros['id_producto'])) {
            $query->where('id_producto', $filtros['id_producto']);
        }

        if (! empty($filtros['id_talla'])) {
            $query->where('id_talla', $filtros['id_talla']);
        }

        if (! empty($filtros['id_color'])) {
            $query->where('id_color', $filtros['id_color']);
        }

        if (array_key_exists('activo', $filtros)) {
            $query->where('activo', $filtros['activo']);
        }

        if (! empty($filtros['buscar'])) {
            $term = strtolower(trim($filtros['buscar']));
            $query->where(function ($q) use ($term): void {
                $q->whereRaw('LOWER(codigo_barra) LIKE ?', ["%{$term}%"])
                  ->orWhereHas('producto', function ($qp) use ($term) {
                      $qp->whereRaw('LOWER(nombre_p) LIKE ?', ["%{$term}%"])
                         ->orWhereRaw('LOWER(codigo_barras) LIKE ?', ["%{$term}%"]);
                  })
                  ->orWhereHas('tallaRelacion', fn ($qt) => $qt->whereRaw('LOWER(valor) LIKE ?', ["%{$term}%"]))
                  ->orWhereHas('colorRelacion', fn ($qc) => $qc->whereRaw('LOWER(nombre) LIKE ?', ["%{$term}%"]));
            });
        }

        if (! empty($filtros['stock_bajo'])) {
            $query->whereHas('producto', function ($q): void {
                $q->whereColumn('variantes_producto.stock_actual', '<=', 'productos.stock_minimo');
            });
        }

        return $query
            ->orderBy('id_variante', 'asc')
            ->paginate($filtros['per_page'] ?? 20);
    }

    /**
     * Crea una nueva variante verificando todas las reglas de negocio.
     *
     * @param array<string, mixed> $datos   Datos validados de StoreVarianteRequest
     * @param int                  $idUsuario ID del usuario autenticado
     *
     * @throws VarianteException Cuando se viola una regla de negocio (esperado, 422)
     */
    public function crearVariante(array $datos, int $idUsuario): VarianteProducto
    {
        return DB::transaction(function () use ($datos, $idUsuario): VarianteProducto {
            // Bloqueo optimista: garantiza que el estado del producto
            // no cambia entre la verificación y la inserción (race condition)
            $producto = Producto::lockForUpdate()->find($datos['id_producto']);

            if (! $producto) {
                throw new VarianteException('El producto especificado no existe.');
            }

            // Regla de negocio: las variantes solo son para productos de tipo 'stock'
            if ($producto->tipo_manejo === TipoManejoProducto::PIEZA_UNICA) {
                throw new VarianteException(
                    'No se pueden crear variantes para un producto de tipo pieza única.'
                );
            }

            // Regla de negocio: el producto debe estar activo
            if (! $producto->activo) {
                throw new VarianteException(
                    'No se pueden agregar variantes a un producto inactivo.'
                );
            }

            $idTalla = $datos['id_talla'] ?? null;
            $idColor = $datos['id_color'] ?? null;

            if (! $idTalla && ! empty($datos['talla'])) {
                $tallaModel = Talla::whereRaw('lower(trim(valor)) = ?', [strtolower(trim($datos['talla']))])->first();
                $idTalla = $tallaModel?->id_talla;
            }

            if (! $idColor && ! empty($datos['color'])) {
                $colorModel = Color::whereRaw('lower(trim(nombre)) = ?', [strtolower(trim($datos['color']))])->first();
                $idColor = $colorModel?->id_color;
            }

            $codigoBarra = $datos['codigo_barra'] ?? null;
            if (empty(trim((string) $codigoBarra))) {
                $codigoBarra = BarcodeService::generarCodigoBarrasUnico();
            }

            $variante = VarianteProducto::create([
                'id_producto'   => $datos['id_producto'],
                'id_talla'      => $idTalla,
                'id_color'      => $idColor,
                'codigo_barra'  => $codigoBarra,
                'stock_actual'  => $datos['stock_actual'] ?? 0,
                'precio_venta'  => $datos['precio_venta'] ?? null,
                'activo'        => $datos['activo'] ?? true,
            ]);

            Log::info('Variante creada', [
                'variante_id'  => $variante->id_variante,
                'producto_id'  => $variante->id_producto,
                'codigo_barra' => $variante->codigo_barra,
                'creado_por'   => $idUsuario,
            ]);

            return $variante;
        });
    }

    /**
     * Obtiene el detalle completo de una variante con sus relaciones.
     */
    public function obtenerDetalle(VarianteProducto $variante): VarianteProducto
    {
        return $variante->loadMissing(self::RELACIONES_COMPLETAS);
    }

    /**
     * Actualiza los campos permitidos de una variante.
     *
     * @param array<string, mixed> $datos   Datos validados de UpdateVarianteRequest
     * @param int                  $idUsuario ID del usuario autenticado
     *
     * @throws VarianteException Cuando se viola una regla de negocio (esperado, 422)
     */
    public function actualizarVariante(
        VarianteProducto $variante,
        array $datos,
        int $idUsuario,
    ): VarianteProducto {
        return DB::transaction(function () use ($variante, $datos, $idUsuario): VarianteProducto {
            $camposActualizables = [];

            if (array_key_exists('id_talla', $datos)) {
                $camposActualizables['id_talla'] = $datos['id_talla'];
            } elseif (! empty($datos['talla'])) {
                $tallaModel = Talla::whereRaw('lower(trim(valor)) = ?', [strtolower(trim($datos['talla']))])->first();
                if ($tallaModel) {
                    $camposActualizables['id_talla'] = $tallaModel->id_talla;
                }
            }

            if (array_key_exists('id_color', $datos)) {
                $camposActualizables['id_color'] = $datos['id_color'];
            } elseif (! empty($datos['color'])) {
                $colorModel = Color::whereRaw('lower(trim(nombre)) = ?', [strtolower(trim($datos['color']))])->first();
                if ($colorModel) {
                    $camposActualizables['id_color'] = $colorModel->id_color;
                }
            }

            if (array_key_exists('codigo_barra', $datos)) {
                $camposActualizables['codigo_barra'] = trim($datos['codigo_barra']);
            }

            if (array_key_exists('stock_actual', $datos)) {
                $camposActualizables['stock_actual'] = (int) $datos['stock_actual'];
            }

            if (array_key_exists('precio_venta', $datos)) {
                $camposActualizables['precio_venta'] = $datos['precio_venta'];
            }

            if (array_key_exists('activo', $datos)) {
                $camposActualizables['activo'] = (bool) $datos['activo'];
            }

            $variante->update($camposActualizables);

            Log::info('Variante actualizada', [
                'variante_id'     => $variante->id_variante,
                'producto_id'     => $variante->id_producto,
                'campos_editados' => array_keys($camposActualizables),
                'actualizado_por' => $idUsuario,
            ]);

            return $variante->load(self::RELACIONES_COMPLETAS);
        });
    }

    /**
     * Desactiva lógicamente una variante (activo = false).
     */
    public function eliminarVariante(VarianteProducto $variante, int $idUsuario): void
    {
        DB::transaction(function () use ($variante, $idUsuario): void {
            $variante->update(['activo' => false, 'stock_actual' => 0]);

            Log::info('Variante desactivada', [
                'variante_id'     => $variante->id_variante,
                'producto_id'     => $variante->id_producto,
                'codigo_barra'    => $variante->codigo_barra,
                'desactivado_por' => $idUsuario,
            ]);
        });
    }

    /**
     * Reactiva lógicamente una variante (activo = true).
     */
    public function activarVariante(VarianteProducto $variante, int $idUsuario): void
    {
        DB::transaction(function () use ($variante, $idUsuario): void {
            $variante->update(['activo' => true]);

            Log::info('Variante reactivada', [
                'variante_id'    => $variante->id_variante,
                'producto_id'    => $variante->id_producto,
                'codigo_barra'   => $variante->codigo_barra,
                'reactivado_por' => $idUsuario,
            ]);
        });
    }
}
