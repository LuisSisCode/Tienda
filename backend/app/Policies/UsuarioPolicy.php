<?php

namespace App\Policies;

use App\Models\Usuario;

class UsuarioPolicy
{
    /**
     * Determina si el usuario autenticado puede asignar/modificar roles
     * de otro usuario. Única fuente de verdad para esta regla,
     * usada tanto en creación (store) como en edición (update).
     */
    public function assignRoles(Usuario $actor): bool
    {
        return $actor->esAdministrador();
    }

    /**
     * Determina si el actor puede restablecer administrativamente la contraseña de un usuario.
     * Se prohíbe estrictamente el auto-reseteo ($actor->id_usuario !== $target->id_usuario)
     * para evitar que un token comprometido permita evadir la validación de contraseña actual en changePassword().
     */
    public function resetPassword(Usuario $actor, Usuario $target): bool
    {
        return $actor->esAdministrador() && ((int) $actor->id_usuario !== (int) $target->id_usuario);
    }

    /**
     * Determina si el actor puede desbloquear una cuenta bloqueada por intentos fallidos.
     */
    public function unlock(Usuario $actor, Usuario $target): bool
    {
        return $actor->esAdministrador();
    }

    /**
     * Determina si el actor puede activar manualmente una cuenta de usuario.
     */
    public function activarManual(Usuario $actor, Usuario $target): bool
    {
        return $actor->esAdministrador();
    }
}