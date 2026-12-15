<?php

namespace App\Http\Requests\Devolucion;

use Illuminate\Foundation\Http\FormRequest;

class StoreDevolucionRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware y Policies.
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
            'motivo' => [
                'required',
                'string',
                'min:5',
                'max:250',
            ],
            'detalles' => [
                'required',
                'array',
                'min:1',
            ],
            'detalles.*.id_detalle_v' => [
                'required',
                'integer',
                'exists:detalle_venta,id_detalle_v',
            ],
            'detalles.*.cantidad' => [
                'required',
                'integer',
                'min:1',
            ],
            'detalles.*.monto_devuelto' => [
                'nullable',
                'numeric',
                'min:0',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'motivo.required' => 'El motivo de la devolución es obligatorio.',
            'motivo.min'      => 'El motivo debe tener al menos 5 caracteres.',
            'motivo.max'      => 'El motivo no puede exceder los 250 caracteres.',
            'detalles.required' => 'Debe especificar al menos un detalle para la devolución.',
            'detalles.array' => 'Los detalles deben ser un arreglo.',
            'detalles.min' => 'Debe especificar al menos un detalle para la devolución.',
            'detalles.*.id_detalle_v.required' => 'El ID del detalle de venta es obligatorio.',
            'detalles.*.id_detalle_v.exists' => 'El ID del detalle de venta especificado no existe.',
            'detalles.*.cantidad.required' => 'La cantidad a devolver es obligatoria.',
            'detalles.*.cantidad.integer' => 'La cantidad a devolver debe ser un número entero.',
            'detalles.*.cantidad.min' => 'La cantidad a devolver debe ser al menos 1.',
            'detalles.*.monto_devuelto.numeric' => 'El monto devuelto debe ser un número.',
            'detalles.*.monto_devuelto.min' => 'El monto devuelto no puede ser negativo.',
        ];
    }
}
