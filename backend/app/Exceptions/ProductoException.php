<?php

namespace App\Exceptions;

use DomainException;

/**
 * Excepción de dominio para reglas de negocio del módulo de Productos.
 *
 * Se lanza para errores esperados de negocio: producto con stock asociado
 * al intentar eliminar, restricciones de integridad, etc.
 * El controlador la captura y responde con el código HTTP apropiado (409/422).
 */
class ProductoException extends DomainException
{
    /**
     * Renderiza la excepción en una respuesta JSON.
     */
    public function render($request): \Illuminate\Http\JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => $this->getMessage(),
        ], 422);
    }
}
