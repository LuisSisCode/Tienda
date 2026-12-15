<?php

namespace App\Policies;

use App\Models\Alquiler;
use App\Models\Usuario;

class AlquilerPolicy
{
    /**
     * Ver listado de alquileres.
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Alquileres', 'puede_ver');
    }

    /**
     * Ver un alquiler específico.
     */
    public function view(Usuario $usuario, Alquiler $alquiler): bool
    {
        return $usuario->hasPermission('Alquileres', 'puede_ver');
    }

    /**
     * Registrar un nuevo contrato de alquiler.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Alquileres', 'puede_crear');
    }

    /**
     * Modificar o registrar devolución / multa de un alquiler.
     */
    public function update(Usuario $usuario, Alquiler $alquiler): bool
    {
        return $usuario->hasPermission('Alquileres', 'puede_editar');
    }
}
