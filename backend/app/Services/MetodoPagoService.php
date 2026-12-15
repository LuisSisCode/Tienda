<?php

namespace App\Services;

use App\Exceptions\MetodoPagoException;
use App\Models\MetodoPago;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class MetodoPagoService
{
    public function listar(?string $buscar): Collection
    {
        $query = MetodoPago::query();

        if (!empty($buscar)) {
            $query->where('nombre', 'ILIKE', '%' . $buscar . '%');
        }

        return $query->orderBy('nombre', 'asc')->get();
    }

    /**
     * @throws MetodoPagoException
     */
    public function crear(string $nombre, ?int $creadoPor): MetodoPago
    {
        $nombre = trim($nombre);

        try {
            $metodo = DB::transaction(fn () => MetodoPago::create(['nombre' => $nombre]));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new MetodoPagoException('Ya existe un método de pago con este nombre.');
        }

        Log::info('Método de pago creado', [
            'metodo_id'  => $metodo->id_metodo_p,
            'nombre'     => $metodo->nombre,
            'creado_por' => $creadoPor,
        ]);

        return $metodo;
    }

    /**
     * @throws MetodoPagoException
     */
    public function actualizar(MetodoPago $metodo, string $nombre, ?int $actualizadoPor): MetodoPago
    {
        $nombre = trim($nombre);
        $nombreAnterior = $metodo->nombre;

        try {
            DB::transaction(fn () => $metodo->update(['nombre' => $nombre]));
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw new MetodoPagoException('Ya existe otro método de pago con este nombre.');
        }

        Log::info('Método de pago actualizado', [
            'metodo_id'       => $metodo->id_metodo_p,
            'nombre_anterior' => $nombreAnterior,
            'nombre_nuevo'    => $metodo->nombre,
            'actualizado_por' => $actualizadoPor,
        ]);

        return $metodo;
    }

    /**
     * Desactiva lógicamente un método de pago (activo = false).
     */
    public function eliminar(MetodoPago $metodo, ?int $eliminadoPor): void
    {
        DB::transaction(function () use ($metodo) {
            $metodo->update(['activo' => false]);
        });

        Log::info('Método de pago desactivado lógicamente', [
            'metodo_id'      => $metodo->id_metodo_p,
            'nombre'         => $metodo->nombre,
            'desactivado_por' => $eliminadoPor,
        ]);
    }

    /**
     * Reactiva lógicamente un método de pago (activo = true).
     */
    public function activar(MetodoPago $metodo, ?int $activadoPor): void
    {
        DB::transaction(function () use ($metodo) {
            $metodo->update(['activo' => true]);
        });

        Log::info('Método de pago reactivado lógicamente', [
            'metodo_id'     => $metodo->id_metodo_p,
            'nombre'        => $metodo->nombre,
            'reactivado_por' => $activadoPor,
        ]);
    }
}