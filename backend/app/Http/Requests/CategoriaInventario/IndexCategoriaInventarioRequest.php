<?php

namespace App\Http\Requests\CategoriaInventario;

use Illuminate\Foundation\Http\FormRequest;

class IndexCategoriaInventarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'id_inventario' => ['sometimes', 'integer', 'exists:inventarios,id_inventario'],
            'activo'        => ['sometimes', 'string', 'in:true,false,1,0,all'],
            'buscar'        => ['sometimes', 'string', 'max:100'],
            'sort_by'       => ['sometimes', 'string', 'in:nombre,creado_en,actualizado_en'],
            'sort_dir'      => ['sometimes', 'string', 'in:asc,desc'],
            'per_page'      => ['sometimes', 'integer', 'min:1', 'max:500'],
        ];
    }
}