<?php

namespace App\Http\Requests\Venta;

use Illuminate\Foundation\Http\FormRequest;

class PrintBoletaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // check_permission:Ventas,puede_ver ya protege la ruta.
    }

    /**
     * Ya NO se aceptan 'pago'/'cambio' desde el cliente (corrige vulnerabilidad
     * de integridad de datos en la boleta impresa). Este Request queda
     * explícito y extensible para futuros parámetros validados del endpoint.
     */
    public function rules(): array
    {
        return [];
    }
}