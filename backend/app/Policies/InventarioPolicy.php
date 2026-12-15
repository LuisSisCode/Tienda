<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\Inventario;

/**
 * Policy para el recurso Inventario (categoría raíz del árbol de inventarios).
 *
 * Espeja los mismos permisos que el middleware check_permission de rutas,
 * añadiendo una segunda capa de defensa en profundidad en el Controller.
 */
class InventarioPolicy
{
    /**
     * Ver el listado de inventarios.
     * Invocado por $this->authorize('viewAny', Inventario::class) en index().
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Ver un inventario específico.
     */
    public function view(Usuario $usuario, Inventario $inventario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Crear un nuevo inventario.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_crear');
    }

    /**
     * Actualizar un inventario existente.
     */
    public function update(Usuario $usuario, Inventario $inventario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Eliminar un inventario.
     */
    public function delete(Usuario $usuario, Inventario $inventario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_eliminar');
    }

    /**
     * Activar/desactivar un inventario.
     */
    public function activar(Usuario $usuario, Inventario $inventario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }
}
