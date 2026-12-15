<?php

namespace App\Policies;

use App\Models\PiezaUnica;
use App\Models\Usuario;

/**
 * Policy de autorización para el recurso PiezaUnica.
 *
 * Usa el sistema de permisos del módulo Inventario como única fuente
 * de verdad. El middleware check_permission es la primera capa; esta
 * Policy es la defensa en profundidad desde el controlador.
 */
class PiezaUnicaPolicy
{
    /**
     * Ver el listado de piezas únicas.
     * Invocado por $this->authorize('viewAny', PiezaUnica::class) en index().
     */
    public function viewAny(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Ver una pieza única específica.
     */
    public function view(Usuario $usuario, PiezaUnica $pieza): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Registrar una nueva pieza única.
     */
    public function create(Usuario $usuario): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_crear');
    }

    /**
     * Actualizar una pieza única.
     */
    public function update(Usuario $usuario, PiezaUnica $pieza): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Eliminar una pieza única.
     */
    public function delete(Usuario $usuario, PiezaUnica $pieza): bool
    {
        return $usuario->hasPermission('Inventario', 'puede_eliminar');
    }
}
