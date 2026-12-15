<?php

namespace App\Http\Requests\Modulo;

use Illuminate\Foundation\Http\FormRequest;

class IndexModuloRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // check_permission:Configuracion,puede_ver ya protege la ruta.
    }

    public function rules(): array
    {
        return [
            'buscar' => ['sometimes', 'string', 'max:100'],
        ];
    }
}
