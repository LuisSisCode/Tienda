<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción base de dominio para el módulo de Usuarios/Auth.
 * El controlador la captura explícitamente -> 422 con mensaje seguro.
 * Cualquier \Throwable no controlado sube al Handler global -> 500 genérico.
 */
class UsuarioException extends DomainException
{
    public static function ultimoAdministrador(): self
    {
        return new self("No se puede desactivar/eliminar al último administrador activo del sistema.");
    }
}