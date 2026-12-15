<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Ventas.
 *
 * Se lanza SOLO para errores esperados de negocio (stock insuficiente,
 * caja cerrada, datos inconsistentes, etc.). El controlador la captura
 * explícitamente y responde 422 con el mensaje seguro.
 *
 * Cualquier otra excepción (\Throwable no capturado) sube al Handler
 * global de Laravel y se traduce a 500 sin exponer detalles internos.
 */
class VentaException extends DomainException
{
    //
}