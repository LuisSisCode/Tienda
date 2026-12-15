<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\Venta;

class VentaPolicy
{
    /**
     * Ver listado de ventas.
     * Invocado por $this->authorize('viewAny', Venta::class) en index().
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_ver');
    }

    /**
     * Ver una venta específica.
     */
    public function view(Usuario $usuario, Venta $venta): bool
    {
        if (! $usuario->hasPermission('Ventas', 'puede_ver')) {
            return false;
        }

        if ($usuario->esAdministrador()) {
            return true;
        }

        // No-administradores (Encargado, Cajero): solo sus propias ventas
        return (int) $venta->id_usuario === (int) $usuario->id_usuario;
    }

    /**
     * Registrar una nueva venta.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_crear');
    }

    /**
     * Revertir / anular una venta.
     *
     * Usa el sistema de permisos como única fuente de verdad.
     * El permiso 'puede_revertir' se asigna solo a roles administradores,
     * eliminando el acoplamiento hardcoded a esAdministrador().
     */
    public function revert(Usuario $usuario, Venta $venta): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_revertir');
    }

    /**
     * Eliminar / revertir una venta (invocado por destroy en VentaController).
     */
    public function delete(Usuario $usuario, Venta $venta): bool
    {
        return $this->revert($usuario, $venta);
    }
}

