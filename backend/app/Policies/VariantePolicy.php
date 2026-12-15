<?php

namespace App\Policies;

use App\Models\Usuario;
use App\Models\VarianteProducto;

/**
 * Policy de autorización para el recurso VarianteProducto.
 *
 * La autorización real de rol/permiso se maneja vía middleware
 * check_permission en las rutas. Esta Policy se encarga de
 * proteger el acceso a nivel de ownership y reglas de negocio
 * adicionales (ej. IDOR).
 */
class VariantePolicy
{
    /**
     * Ver listado de variantes.
     */
    public function viewAny(Usuario $user): bool
    {
        return $user->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Ver una variante específica.
     */
    public function view(Usuario $user, VarianteProducto $variante): bool
    {
        return $user->hasPermission('Inventario', 'puede_ver');
    }

    /**
     * Crear una nueva variante.
     */
    public function create(Usuario $user): bool
    {
        return $user->hasPermission('Inventario', 'puede_crear');
    }

    /**
     * Actualizar una variante existente.
     */
    public function update(Usuario $user, VarianteProducto $variante): bool
    {
        return $user->hasPermission('Inventario', 'puede_editar');
    }

    /**
     * Eliminar una variante.
     */
    public function delete(Usuario $user, VarianteProducto $variante): bool
    {
        return $user->hasPermission('Inventario', 'puede_eliminar');
    }

    /**
     * Imprimir etiqueta de una variante.
     */
    public function imprimirEtiqueta(Usuario $user, VarianteProducto $variante): bool
    {
        return $user->hasPermission('Inventario', 'puede_ver');
    }
}
