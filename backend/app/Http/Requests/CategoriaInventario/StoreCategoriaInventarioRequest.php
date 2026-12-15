<?php

namespace App\Http\Requests\CategoriaInventario;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCategoriaInventarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->filled('nombre')) {
            $this->merge(['nombre' => trim($this->nombre)]);
        }
    }

    public function rules(): array
    {
        return [
            'id_inventario' => [
                'required',
                'integer',
                'exists:inventarios,id_inventario',
            ],
            'nombre' => [
                'required',
                'string',
                'min:2',
                'max:80',
                Rule::unique('categoria_inventarios', 'nombre')
                    ->where('id_inventario', $this->input('id_inventario')),
            ],
            'descripcion' => [
                'nullable',
                'string',
                'max:200',
            ],
        ];
    }

    public function attributes(): array
    {
        return [
            'id_inventario' => 'inventario',
            'nombre'        => 'nombre de la categoría',
            'descripcion'   => 'descripción',
        ];
    }

    public function messages(): array
    {
        return [
            'id_inventario.exists' => 'El inventario seleccionado no existe.',
            'nombre.unique'        => 'Ya existe una categoría con este nombre en el inventario seleccionado.',
        ];
    }
}