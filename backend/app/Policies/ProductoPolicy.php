<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\Producto;

class ProductoPolicy
{
    /**
     * Ver el listado de productos.
     * Invocado por $this->authorize('viewAny', Producto::class) en index().
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Ver un producto específico.
     */
    public function view(Usuario $usuario, Producto $producto): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_crear');
    }

    public function update(Usuario $usuario, Producto $producto): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }

    public function delete(Usuario $usuario, Producto $producto): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_eliminar');
    }

    /**
     * Determina si el usuario puede ver los costos de compra y auditoría sensible.
     * Habilitado para administradores y encargados (necesario para registrar compras
     * viendo y actualizando el precio de compra actual del producto).
     */
    public function verCostos(Usuario $usuario): bool
    {
        return $usuario->esAdministrador() || $usuario->esEncargado();
    }

    /**
     * Determina si el usuario puede editar campos avanzados (código de barras, subcategoría, tipo de manejo, etc.).
     */
    public function updateAdvanced(Usuario $usuario, ?Producto $producto = null): bool
    {
        return $usuario->esAdministrador() || $usuario->hasPermission('Inventario', 'puede_editar_avanzado');
    }
}
