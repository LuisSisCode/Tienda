<?php

namespace App\Services;

use App\Exceptions\ClienteException;
use App\Models\Cliente;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ClienteService
{
    /**
     * Lista todos los clientes aplicando filtros y ordenamiento.
     */
    public function listar(array $filtros): \Illuminate\Contracts\Pagination\LengthAwarePaginator
    {
        $query = Cliente::query();

        // Búsqueda por nombre, cédula o teléfono
        if (!empty($filtros['buscar'])) {
            $term = $filtros['buscar'];
            $query->where(function ($q) use ($term) {
                $q->where('nombre', 'ILIKE', "%{$term}%")
                  ->orWhere('cedula_i', 'ILIKE', "%{$term}%")
                  ->orWhere('telefono', 'ILIKE', "%{$term}%");
            });
        }

        // Ordenamiento con whitelist para prevenir SQL injection
        $allowedSorts = ['nombre', 'cedula_i', 'creado_en'];
        $sortBy  = in_array($filtros['sort_by'] ?? null, $allowedSorts, true) ? $filtros['sort_by'] : 'creado_en';
        $sortDir = strtolower($filtros['sort_dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        return $query->orderBy($sortBy, $sortDir)
            ->paginate($filtros['per_page'] ?? 15);
    }

    /**
     * Obtiene los detalles de un cliente específico.
     */
    public function obtenerDetalle(int $id): Cliente
    {
        return Cliente::findOrFail($id);
    }
    /**
     * Registra un nuevo cliente en el sistema.
     *
     * @throws ClienteException
     */
    public function registrarCliente(array $datos, ?int $idUsuario): Cliente
    {
        return DB::transaction(function () use ($datos, $idUsuario) {
            $cliente = Cliente::create([
                'nombre'    => trim($datos['nombre']),
                'telefono'  => !empty($datos['telefono']) ? trim($datos['telefono']) : null,
                'cedula_i'  => !empty($datos['cedula_i']) ? strtoupper(trim($datos['cedula_i'])) : null,
                'direccion' => !empty($datos['direccion']) ? trim($datos['direccion']) : null,
            ]);

            Log::info('Cliente registrado a través del Servicio', [
                'cliente_id'     => $cliente->id_cliente,
                'nombre'         => $cliente->nombre,
                'registrado_por' => $idUsuario,
            ]);

            return $cliente;
        });
    }

    /**
     * Actualiza los datos de un cliente existente.
     *
     * @throws ClienteException
     */
    public function actualizarCliente(int $id, array $datos, ?int $idUsuario): Cliente
    {
        return DB::transaction(function () use ($id, $datos, $idUsuario) {
            $cliente = Cliente::findOrFail($id);

            $updateData = [];

            if (array_key_exists('nombre', $datos)) {
                $updateData['nombre'] = trim($datos['nombre']);
            }

            if (array_key_exists('telefono', $datos)) {
                $updateData['telefono'] = !empty($datos['telefono']) ? trim($datos['telefono']) : null;
            }

            if (array_key_exists('cedula_i', $datos)) {
                $updateData['cedula_i'] = !empty($datos['cedula_i']) ? strtoupper(trim($datos['cedula_i'])) : null;
            }

            if (array_key_exists('direccion', $datos)) {
                $updateData['direccion'] = !empty($datos['direccion']) ? trim($datos['direccion']) : null;
            }

            $cliente->update($updateData);

            Log::info('Cliente actualizado a través del Servicio', [
                'cliente_id'      => $cliente->id_cliente,
                'campos_editados' => array_keys($updateData),
                'actualizado_por' => $idUsuario,
            ]);

            return $cliente->fresh();
        });
    }

    /**
     * Desactiva lógicamente un cliente (activo = false) preservando su historial.
     */
    public function eliminarCliente(int $id, ?int $idUsuario): void
    {
        DB::transaction(function () use ($id, $idUsuario) {
            $cliente = Cliente::findOrFail($id);
            $cliente->update(['activo' => false]);

            Log::info('Cliente desactivado lógicamente', [
                'cliente_id'      => $id,
                'nombre'          => $cliente->nombre,
                'desactivado_por' => $idUsuario,
            ]);
        });
    }

    /**
     * Reactiva lógicamente un cliente (activo = true).
     */
    public function activarCliente(int $id, ?int $idUsuario): void
    {
        DB::transaction(function () use ($id, $idUsuario) {
            $cliente = Cliente::findOrFail($id);
            $cliente->update(['activo' => true]);

            Log::info('Cliente reactivado lógicamente', [
                'cliente_id'     => $id,
                'nombre'         => $cliente->nombre,
                'reactivado_por' => $idUsuario,
            ]);
        });
    }
}
