<?php

namespace App\Http\Requests\Venta;

use Illuminate\Foundation\Http\FormRequest;

class IndexVentaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // check_permission:Ventas,puede_ver ya protege la ruta.
    }

    public function rules(): array
    {
        return [
            'buscar' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'id_usuario' => ['sometimes', 'integer', 'exists:usuarios,id_usuario'],
            'id_caja' => ['sometimes', 'integer', 'exists:cajas,id_caja'],
            'id_metodo_pago' => ['sometimes', 'integer', 'exists:metodo_pago,id_metodo_p'],
            'estado' => ['sometimes', 'string', 'in:completada,anulada,devuelta'],
            'fecha_desde' => ['sometimes', 'date'],
            'fecha_hasta' => ['sometimes', 'date', 'after_or_equal:fecha_desde'],
            'sort_by' => ['sometimes', 'string', 'in:fecha_hora,total,numero_boleta'],
            'sort_dir' => ['sometimes', 'string', 'in:asc,desc'],
        ];
    }

    public function messages(): array
    {
        return [
            'fecha_hasta.after_or_equal' => 'La fecha hasta debe ser igual o posterior a la fecha desde.',
            'estado.in' => 'El estado debe ser "completada", "anulada" o "devuelta".',
        ];
    }
}
