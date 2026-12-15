<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\Compra;

class CompraPolicy
{
    /**
     * Ver listado de compras.
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Compras', 'puede_ver')
            || $usuario->hasPermission('Inventario', 'puede_ver')
            || $usuario->hasPermission('Finanzas', 'puede_ver');
    }

    /**
     * Ver una compra específica.
     */
    public function view(Usuario $usuario, Compra $compra): bool
    {
        return $usuario->hasPermission('Compras', 'puede_ver')
            || $usuario->hasPermission('Inventario', 'puede_ver')
            || $usuario->hasPermission('Finanzas', 'puede_ver');
    }

    /**
     * Registrar una nueva compra.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Compras', 'puede_crear')
            || $usuario->hasPermission('Inventario', 'puede_crear')
            || $usuario->hasPermission('Finanzas', 'puede_crear');
    }

    /**
     * Modificar una compra existente.
     */
    public function update(Usuario $usuario, Compra $compra): bool
    {
        return $usuario->esAdministrador()
            || $usuario->hasPermission('Compras', 'puede_editar')
            || $usuario->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Anular / revertir una compra existente (solo administradores).
     */
    public function delete(Usuario $usuario, Compra $compra): bool
    {
        return $usuario->esAdministrador();
    }
}
