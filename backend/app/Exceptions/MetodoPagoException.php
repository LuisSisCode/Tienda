<?php

namespace App\Exceptions;

use Exception;

/**
 * Excepción de dominio para violaciones de reglas de negocio
 * relacionadas al módulo de Métodos de Pago (nombre duplicado,
 * eliminación con historial asociado, etc.).
 *
 * El Controller la captura y la traduce al status HTTP correspondiente
 * (422 para conflictos de validación de negocio, 409 para conflictos
 * de integridad referencial en destroy()).
 */
class MetodoPagoException extends Exception
{
    //
}