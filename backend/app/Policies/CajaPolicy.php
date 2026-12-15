<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\Caja;

class CajaPolicy
{
    /**
     * Ver listado de cajas e historial.
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_ver');
    }

    /**
     * Ver una caja específica o su resumen/ticket PDF.
     */
    public function view(Usuario $usuario, ?Caja $caja = null): bool
    {
        if (!$usuario->hasPermission('Ventas', 'puede_ver')) {
            return false;
        }

        // Administradores tienen acceso irrestricto
        if ($usuario->esAdministrador()) {
            return true;
        }

        if (!$caja) {
            return true;
        }

        $esPropietario = (int) $caja->id_usuario_apertura === (int) $usuario->id_usuario
            || (int) $caja->id_usuario_cierre === (int) $usuario->id_usuario;

        // Para no-administradores (incluido Encargado): ESTRICTAMENTE solo sus propias cajas
        return $esPropietario;
    }

    /**
     * Abrir una nueva caja.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_crear');
    }

    /**
     * Registrar movimientos manuales de efectivo (ingresos / egresos).
     */
    public function registrarMovimiento(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_crear');
    }

    /**
     * Cerrar turno de caja.
     */
    public function close(Usuario $usuario, ?Caja $caja = null): bool
    {
        return $usuario->hasPermission('Ventas', 'puede_editar');
    }
}
