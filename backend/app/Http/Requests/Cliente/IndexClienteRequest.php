<?php

namespace App\Http\Requests\Cliente;

use Illuminate\Foundation\Http\FormRequest;

class IndexClienteRequest extends FormRequest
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
            'buscar'   => ['sometimes', 'nullable', 'string', 'max:100'],
            'sort_by'  => ['sometimes', 'string', 'in:nombre,cedula_i,creado_en'],
            'sort_dir' => ['sometimes', 'string', 'in:asc,desc,ASC,DESC'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
