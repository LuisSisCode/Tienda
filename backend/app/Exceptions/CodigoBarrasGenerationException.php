<?php

namespace App\Exceptions;

use Exception;

class CodigoBarrasGenerationException extends Exception
{
    public function __construct(string $message = 'No se pudo generar un código de barras único tras varios intentos.', int $code = 409)
    {
        parent::__construct($message, $code);
    }
}
