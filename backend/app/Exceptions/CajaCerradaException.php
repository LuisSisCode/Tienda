<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción específica para cuando una operación requiere una caja abierta
 * y no la hay. El Controller la traduce a 409 (conflicto de estado del
 * sistema, no un error de validación del usuario).
 */
class CajaCerradaException extends DomainException
{
    //
}