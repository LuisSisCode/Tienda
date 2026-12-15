<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Variantes.
 *
 * Se lanza SOLO para errores esperados de negocio (producto inactivo,
 * tipo incompatible, código de barra duplicado, etc.). El controlador
 * la captura explícitamente y responde 422 con el mensaje seguro.
 *
 * Cualquier otra excepción (\Throwable no capturada) sube al Handler
 * global de Laravel y se traduce a 500 sin exponer detalles internos.
 */
class VarianteException extends DomainException
{
    //
}
