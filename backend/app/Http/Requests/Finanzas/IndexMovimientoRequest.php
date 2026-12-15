<?php

namespace App\Http\Requests\Finanzas;

use Illuminate\Foundation\Http\FormRequest;

class IndexMovimientoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'id_movimiento' => ['sometimes', 'nullable', 'integer', 'exists:categoria_financiero,id_movimiento'],
            'tipo'          => ['sometimes', 'nullable', 'string', 'in:todos,ingreso,egreso'],
            'buscar'        => ['sometimes', 'nullable', 'string', 'max:100'],
            'fecha_desde'   => ['sometimes', 'nullable', 'date'],
            'fecha_hasta'   => ['sometimes', 'nullable', 'date', 'after_or_equal:fecha_desde'],
            'fecha_inicio'  => ['sometimes', 'nullable', 'date'],
            'fecha_fin'     => ['sometimes', 'nullable', 'date'],
            'sort_by'       => ['sometimes', 'nullable', 'string', 'in:fecha,monto,creado_en,descripcion,id_financiero,numero_comprobante'],
            'sort_dir'      => ['sometimes', 'nullable', 'string', 'in:asc,desc,ASC,DESC'],
            'per_page'      => ['sometimes', 'nullable', 'integer', 'min:1', 'max:5000'],
            'formato'       => ['sometimes', 'nullable', 'string', 'in:pdf,xlsx,csv,excel'],
            'periodo'       => ['sometimes', 'nullable', 'string'],
        ];
    }

}