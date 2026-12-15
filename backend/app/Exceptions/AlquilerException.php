<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Alquileres
 * (cliente inexistente, pieza no disponible, fechas inválidas, etc.).
 * El Controller la traduce a 422.
 */
class AlquilerException extends DomainException
{
    //
}