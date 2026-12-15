<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio genérica para el módulo de Caja
 * (permisos insuficientes, caja ya cerrada, intento de doble apertura, etc.).
 * El Controller la traduce a 422.
 */
class CajaException extends DomainException
{
    //
}