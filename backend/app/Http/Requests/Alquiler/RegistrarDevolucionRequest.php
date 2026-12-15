<?php

namespace App\Http\Requests\Alquiler;

use Illuminate\Foundation\Http\FormRequest;

class RegistrarDevolucionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }


    public function rules(): array
    {
        return [
            'multa_retraso' => [
                'sometimes',
                'numeric',
                'min:0',
                'max:9999.99',
            ],
            'multa_danio' => [
                'sometimes',
                'numeric',
                'min:0',
                'max:9999.99',
            ],
            'devuelve_garantia' => [
                'sometimes',
                'boolean',
            ],
            'detalles' => [
                'required',
                'array',
                'min:1',
            ],
            'detalles.*.id_pieza' => [
                'required',
                'integer',
                'exists:piezas_unicas,id_pieza',
            ],
            'detalles.*.condicion_devolucion' => [
                'nullable',
                'string',
                'max:200',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'multa_retraso'     => 'multa por retraso',
            'multa_danio'       => 'multa por daño',
            'devuelve_garantia' => 'devolver garantía',
            'detalles'          => 'detalles de devolución',
            'detalles.*.id_pieza' => 'pieza única',
            'detalles.*.condicion_devolucion' => 'condición de devolución',
        ];
    }
}
