<?php

namespace App\Http\Requests\Caja;

use Illuminate\Foundation\Http\FormRequest;

class CerrarCajaRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'monto_cierre' => [
                'required',
                'numeric',
                'min:0',
                'max:9999999.99', // MEDIO-3A: alineado con decimal(10,2) de BD. Antes era 99999.99.
            ],
            // Nota: cajas.observaciones es sobreescrito por CajaService::cerrarCaja() con el
            // texto de auditoría completo (MEDIO-3C). Este campo valida solo el comentario
            // de entrada del cajero; el texto generado puede superar los 300 chars sin problema.
            'observaciones' => [
                'nullable',
                'string',
                'max:300',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'monto_cierre'  => 'monto de cierre físico',
            'observaciones' => 'observaciones de cierre',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'monto_cierre.min' => 'El monto de cierre físico no puede ser un valor negativo.',
        ];
    }
}
