<?php

namespace App\Http\Requests\CategoriaInventario;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCategoriaInventarioRequest extends FormRequest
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
                'sometimes',
                'integer',
                'exists:inventarios,id_inventario',
            ],
            'nombre' => [
                'sometimes',
                'string',
                'min:2',
                'max:80',
                Rule::unique('categoria_inventarios', 'nombre')
                    ->ignore($this->route('categoria_inventario')?->id_categoria, 'id_categoria')
                    ->where('id_inventario', $this->getIdInventarioEfectivo()),
            ],
            'descripcion' => [
                'sometimes',
                'nullable',
                'string',
                'max:200',
            ],
        ];
    }

    protected function getIdInventarioEfectivo(): ?int
    {
        return $this->filled('id_inventario')
            ? (int) $this->input('id_inventario')
            : $this->route('categoria_inventario')?->id_inventario;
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
            'nombre.unique'        => 'Ya existe otra categoría con este nombre en el inventario seleccionado.',
        ];
    }
}