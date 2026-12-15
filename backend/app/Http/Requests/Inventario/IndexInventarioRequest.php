<?php

namespace App\Http\Requests\Inventario;

use Illuminate\Foundation\Http\FormRequest;

class IndexInventarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'activo' => ['sometimes', 'string', 'in:true,false,1,0,all'],
            'buscar' => ['sometimes', 'string', 'max:100'],
        ];
    }
}