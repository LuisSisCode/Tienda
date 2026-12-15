<?php

namespace App\Http\Requests\Compra;

use Illuminate\Foundation\Http\FormRequest;

class IndexCompraRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Protegido por check_permission y policy
    }

    public function rules(): array
    {
        return [
            'buscar'         => ['sometimes', 'string', 'max:50'],
            'id_usuario'     => ['sometimes', 'integer', 'exists:usuarios,id_usuario'],
            'estado'         => ['sometimes', 'string', 'in:completada,anulada,todas'],
            'metodo_pago'    => ['sometimes', 'string', 'max:50'],
            'fecha_desde'    => ['sometimes', 'date'],
            'fecha_hasta'    => ['sometimes', 'date', 'after_or_equal:fecha_desde'],
            'sort_by'        => ['sometimes', 'string', 'in:id_compra,fecha_compra,monto_total,creado_en'],
            'sort_dir'       => ['sometimes', 'string', 'in:asc,desc'],
            'per_page'       => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function messages(): array
    {
        return [
            'fecha_hasta.after_or_equal' => 'La fecha hasta debe ser igual o posterior a la fecha desde.',
        ];
    }
}
