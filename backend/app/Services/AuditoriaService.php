<?php

namespace App\Services;

use App\Exceptions\AuditoriaException;
use App\Models\Auditoria;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class AuditoriaService
{
    /**
     * Lista la bitácora de auditoría con filtros, ordenamiento y paginación.
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $query = Auditoria::with('usuario');

        // Filtro por usuario
        if (!empty($filtros['id_usuario'])) {
            $query->where('id_usuario', (int) $filtros['id_usuario']);
        }

        // Filtro por tabla afectada
        if (!empty($filtros['tabla_afectada'])) {
            $query->where('tabla_afectada', trim($filtros['tabla_afectada']));
        }

        // Filtro por acción (INSERT, UPDATE, DELETE, etc.)
        if (!empty($filtros['accion'])) {
            $query->where('accion', strtoupper(trim($filtros['accion'])));
        }

        // Filtro por rango de fechas utilizando comparaciones directas de timestamp
        // para aprovechar los índices de la base de datos
        if (!empty($filtros['fecha_desde'])) {
            $query->where('fecha', '>=', trim($filtros['fecha_desde']) . ' 00:00:00');
        }
        if (!empty($filtros['fecha_hasta'])) {
            $query->where('fecha', '<=', trim($filtros['fecha_hasta']) . ' 23:59:59');
        }

        // Búsqueda por ID de registro o por texto en tabla afectada/acción
        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $query->where(function ($q) use ($term) {
                $q->where('tabla_afectada', 'ILIKE', "%{$term}%")
                  ->orWhere('accion', 'ILIKE', "%{$term}%");

                if (is_numeric($term)) {
                    $q->orWhere('id_registro', (int) $term);
                }
            });
        }

        // Ordenamiento seguro
        $allowedSorts = ['fecha', 'tabla_afectada', 'accion'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'fecha';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        $perPage = max(1, min((int) ($filtros['per_page'] ?? 25), 100));

        return $query->orderBy($sortBy, $sortDir)->paginate($perPage);
    }

    /**
     * Obtiene un registro específico de auditoría.
     */
    public function obtenerDetalle(int $id): Auditoria
    {
        return Auditoria::with('usuario')->findOrFail($id);
    }

    /**
     * Registra explícitamente una acción de negocio o evento especial en la bitácora.
     */
    public static function registrarAccionEspecial(
        ?int $idUsuario,
        string $tablaAfectada,
        ?int $idRegistro,
        string $accion,
        ?array $datosAntes = null,
        ?array $datosDespues = null
    ): Auditoria {
        return Auditoria::create([
            'id_usuario'     => $idUsuario,
            'tabla_afectada' => $tablaAfectada,
            'id_registro'    => $idRegistro,
            'accion'         => strtoupper(trim($accion)),
            'datos_antes'    => $datosAntes,
            'datos_despues'  => $datosDespues,
        ]);
    }

    /**
     * Lista la bitácora de auditoría de seguridad con filtros y paginación.
     */
    public function listarSeguridad(array $filtros): LengthAwarePaginator
    {
        $query = \App\Models\AuditoriaSeguridad::with(['actor', 'afectado']);

        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $query->where(function ($q) use ($term) {
                $q->where('evento', 'ILIKE', "%{$term}%")
                  ->orWhere('direccion_ip', 'ILIKE', "%{$term}%")
                  ->orWhere('sistema_operativo', 'ILIKE', "%{$term}%")
                  ->orWhere('navegador', 'ILIKE', "%{$term}%")
                  ->orWhereHas('actor', function ($aq) use ($term) {
                      $aq->where('nombre', 'ILIKE', "%{$term}%")
                         ->orWhere('apellido', 'ILIKE', "%{$term}%")
                         ->orWhere('correo', 'ILIKE', "%{$term}%");
                  });
            });
        }

        if (!empty($filtros['evento'])) {
            $query->where('evento', trim($filtros['evento']));
        }

        if (!empty($filtros['fecha_desde'])) {
            $query->where('fecha_hora', '>=', trim($filtros['fecha_desde']) . ' 00:00:00');
        }
        if (!empty($filtros['fecha_hasta'])) {
            $query->where('fecha_hora', '<=', trim($filtros['fecha_hasta']) . ' 23:59:59');
        }

        $perPage = max(1, min((int) ($filtros['per_page'] ?? 25), 100));

        return $query->orderBy('fecha_hora', 'desc')->paginate($perPage);
    }
}
