<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para violaciones de reglas de negocio
 * del módulo de Inventarios (nombre duplicado, eliminación con
 * categorías asociadas, etc.).
 */
class InventarioException extends DomainException
{
    //
}