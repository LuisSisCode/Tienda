<?php

namespace App\Http\Requests\Alquiler;

use App\Enums\EstadoAlquiler;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class IndexAlquilerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'id_cliente' => ['sometimes', 'integer', 'exists:clientes,id_cliente'],
            'id_usuario' => ['sometimes', 'integer', 'exists:usuarios,id_usuario'],
            'estado'     => ['sometimes', 'string', new Enum(EstadoAlquiler::class)],
            'buscar'     => ['sometimes', 'string', 'max:100'],
            'sort_by'    => ['sometimes', 'string', 'in:fecha_alquiler,fecha_devolucion_estimada,total_alquiler'],
            'sort_dir'   => ['sometimes', 'string', 'in:asc,desc'],
            'per_page'   => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}