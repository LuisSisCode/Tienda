<?php

namespace App\Http\Requests\Caja;

use App\Enums\EstadoCaja;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class IndexCajaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'estado'     => ['sometimes', 'string', new Enum(EstadoCaja::class)],
            'id_usuario' => ['sometimes', 'nullable', 'integer', 'exists:usuarios,id_usuario'],
            'desde'      => ['sometimes', 'nullable', 'date'],
            'hasta'      => ['sometimes', 'nullable', 'date'],
            'sort_by'    => ['sometimes', 'string', 'in:id_caja,fecha_apertura,fecha_cierre,monto_apertura,monto_cierre,estado'],
            'sort_dir'   => ['sometimes', 'string', 'in:asc,desc'],
            'per_page'   => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}