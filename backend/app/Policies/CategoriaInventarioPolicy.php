<?php

namespace App\Policies;

use App\Models\CategoriaInventario;
use App\Models\Usuario;

class CategoriaInventarioPolicy
{
    /**
     * Ver el listado de categorías de inventario.
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Ver una categoría de inventario específica.
     */
    public function view(Usuario $usuario, CategoriaInventario $categoria): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Crear una nueva categoría de inventario.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_crear');
    }

    /**
     * Actualizar una categoría de inventario existente.
     */
    public function update(Usuario $usuario, CategoriaInventario $categoria): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Eliminar una categoría de inventario.
     */
    public function delete(Usuario $usuario, CategoriaInventario $categoria): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_eliminar');
    }

    /**
     * Activar/desactivar una categoría de inventario.
     */
    public function activar(Usuario $usuario, CategoriaInventario $categoria): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Determina si el usuario puede mover una categoría de un inventario a otro.
     * Acción sensible: arrastra todos los productos de la categoría al nuevo
     * inventario, afectando reportes de stock/valor por inventario.
     */
    public function moverInventario(Usuario $actor): bool
    {
        return $actor->esAdministrador();
    }
}