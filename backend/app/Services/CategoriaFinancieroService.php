<?php

namespace App\Services;

use App\Enums\TipoMovimientoFin;
use App\Exceptions\CategoriaFinancieroException;
use App\Models\CategoriaFinanciero;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CategoriaFinancieroService
{
    public function listar(array $filtros): Collection
    {
        $query = CategoriaFinanciero::activas()->withCount('movimientosFinancieros');

        if (!empty($filtros['tipo'])) {
            $query->where('tipo', $filtros['tipo']);
        }

        if (!empty($filtros['clasificacion'])) {
            $query->where('clasificacion', $filtros['clasificacion']);
        }

        if (!empty($filtros['buscar'])) {
            $query->where('nombre', 'ILIKE', '%' . $filtros['buscar'] . '%');
        }

        return $query->orderBy('tipo', 'asc')->orderBy('nombre', 'asc')->get();
    }

    /**
     * @throws CategoriaFinancieroException
     */
    public function crear(array $datos, ?int $creadoPor): CategoriaFinanciero
    {
        $nombre = trim($datos['nombre']);
        $tipo = $datos['tipo'];
        $clasificacion = $tipo === TipoMovimientoFin::EGRESO->value ? ($datos['clasificacion'] ?? null) : null;

        try {
            $categoria = DB::transaction(fn () => CategoriaFinanciero::create([
                'nombre'        => $nombre,
                'descripcion'   => $datos['descripcion'] ?? null,
                'tipo'          => $tipo,
                'clasificacion' => $clasificacion,
            ]));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new CategoriaFinancieroException('Ya existe una categoría financiera con este nombre.');
        }

        Log::info('Categoría financiera creada', [
            'categoria_id' => $categoria->id_movimiento,
            'nombre'       => $categoria->nombre,
            'tipo'         => $categoria->tipo?->value,
            'creado_por'   => $creadoPor,
        ]);

        return $categoria;
    }

    /**
     * Actualiza una categoría financiera.
     *
     * Regla combinada para 'clasificacion' cuando el tipo (actual o nuevo) es 'ingreso':
     * - Si el valor enviado coincide con el actual (o es null), se ignora sin error
     *   (tolera formularios que reenvían el estado completo sin cambios reales).
     * - Si el valor enviado es distinto al actual, se lanza CategoriaFinancieroException
     *   (bloquea intentos reales de asignar una clasificación indebida).
     *
     * @throws CategoriaFinancieroException
     */
    public function actualizar(CategoriaFinanciero $categoria, array $datos, ?int $actualizadoPor): CategoriaFinanciero
    {
        $campos = [];

        if (array_key_exists('nombre', $datos) && $datos['nombre'] !== null) {
            $nuevoNombre = trim($datos['nombre']);
            if ($categoria->es_sistema && $nuevoNombre !== $categoria->nombre) {
                throw new CategoriaFinancieroException("No se puede renombrar «{$categoria->nombre}»: es una categoría del sistema.");
            }
            $campos['nombre'] = $nuevoNombre;
        }

        if (array_key_exists('descripcion', $datos)) {
            $campos['descripcion'] = $datos['descripcion'];
        }

        if (array_key_exists('tipo', $datos) && $datos['tipo'] !== null) {
            $campos['tipo'] = $datos['tipo'];
            if ($datos['tipo'] === TipoMovimientoFin::INGRESO->value) {
                $campos['clasificacion'] = null;
            }
        }

        if (array_key_exists('clasificacion', $datos)) {
            $tipoActual = $campos['tipo'] ?? $categoria->tipo?->value;

            if ($tipoActual === TipoMovimientoFin::EGRESO->value) {
                $campos['clasificacion'] = $datos['clasificacion'];
            } elseif ($datos['clasificacion'] !== null && $datos['clasificacion'] !== $categoria->clasificacion?->value) {
                throw new CategoriaFinancieroException('La clasificación no aplica para categorías de tipo ingreso.');
            }
            // Si el valor enviado es null o coincide con el actual, se ignora sin error.
        }

        try {
            DB::transaction(fn () => $categoria->update($campos));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new CategoriaFinancieroException('Ya existe otra categoría financiera con este nombre.');
        }

        Log::info('Categoría financiera actualizada', [
            'categoria_id'    => $categoria->id_movimiento,
            'campos_editados' => array_keys($campos),
            'actualizado_por' => $actualizadoPor,
        ]);

        return $categoria->fresh();
    }

    /**
     * Desactiva lógicamente una categoría financiera (activo = false).
     */
    public function eliminar(CategoriaFinanciero $categoria, ?int $eliminadoPor): void
    {
        if ($categoria->es_sistema) {
            throw new CategoriaFinancieroException(
                "No se puede desactivar: «{$categoria->nombre}» es una categoría del sistema."
            );
        }

        DB::transaction(function () use ($categoria) {
            $categoria->update(['activo' => false]);
        });

        Log::info('Categoría financiera desactivada lógicamente', [
            'categoria_id'   => $categoria->id_movimiento,
            'nombre'         => $categoria->nombre,
            'desactivado_por' => $eliminadoPor,
        ]);
    }

    /**
     * Reactiva lógicamente una categoría financiera (activo = true).
     */
    public function activar(CategoriaFinanciero $categoria, ?int $activadoPor): void
    {
        DB::transaction(function () use ($categoria) {
            $categoria->update(['activo' => true]);
        });

        Log::info('Categoría financiera reactivada lógicamente', [
            'categoria_id'  => $categoria->id_movimiento,
            'nombre'        => $categoria->nombre,
            'reactivado_por' => $activadoPor,
        ]);
    }
}