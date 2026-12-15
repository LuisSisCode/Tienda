<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Roles y Permisos.
 *
 * Se lanza SOLO para errores esperados de negocio (rol con usuarios asignados,
 * auto-revocación de permisos, nombre duplicado, etc.). El controlador la
 * captura explícitamente y responde con el código HTTP apropiado.
 *
 * Cualquier otra excepción (\Throwable no capturada) sube al Handler
 * global de Laravel → 500 sin exponer detalles internos.
 */
class RolException extends DomainException
{
    //
}
