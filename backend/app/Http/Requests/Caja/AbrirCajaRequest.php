<?php

namespace App\Http\Requests\Caja;

use Illuminate\Foundation\Http\FormRequest;

class AbrirCajaRequest extends FormRequest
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
            'monto_apertura' => [
                'required',
                'numeric',
                'min:0',
                'max:9999999.99', // MEDIO-NEW-4: alineado con decimal(10,2) de BD (antes era 9999.99)
            ],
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
            'monto_apertura' => 'monto de apertura',
            'observaciones'  => 'observaciones de apertura',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'monto_apertura.min' => 'El monto de apertura no puede ser un valor negativo.',
        ];
    }
}
