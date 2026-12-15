<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Piezas Únicas.
 *
 * Se lanza para errores esperados de negocio: estado bloqueado, historial
 * de transacciones, tipo de producto incorrecto, código de barras duplicado.
 * El controlador la captura y responde con el código HTTP apropiado (409/422).
 */
class PiezaUnicaException extends DomainException
{
    //
}
