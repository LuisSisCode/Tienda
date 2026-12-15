<?php

namespace App\Http\Requests\Finanzas;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMovimientoRequest extends FormRequest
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
            'id_movimiento' => [
                'required',
                'integer',
                Rule::exists('categoria_financiero', 'id_movimiento')->where('activo', true),
            ],
            'monto' => [
                'required',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'descripcion' => [
                'required',
                'string',
                'min:3',
                'max:200',
            ],
            'numero_comprobante' => [
                'nullable',
                'string',
                'max:50',
            ],
            'fecha' => [
                'nullable',
                'date',
                'before_or_equal:now',
            ],

        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'id_movimiento'      => 'categoría financiera',
            'monto'              => 'monto del movimiento',
            'descripcion'        => 'descripción',
            'numero_comprobante' => 'número de comprobante',
            'fecha'              => 'fecha del movimiento',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_movimiento.exists'   => 'La categoría financiera seleccionada no existe o está desactivada.',
            'monto.min'              => 'El monto debe ser mayor a cero.',
            'fecha.before_or_equal'  => 'La fecha del movimiento no puede ser una fecha futura.',
        ];
    }
}
