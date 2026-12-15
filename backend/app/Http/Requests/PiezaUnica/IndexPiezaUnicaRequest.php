<?php

namespace App\Http\Requests\PiezaUnica;

use App\Enums\EstadoPieza;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

/**
 * Valida y sanitiza los parámetros de query string para el listado de piezas únicas.
 */
class IndexPiezaUnicaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // check_permission:Inventario,puede_ver protege la ruta.
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('solo_alquiler')) {
            $this->merge([
                'solo_alquiler' => filter_var($this->solo_alquiler, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE),
            ]);
        }
    }

    public function rules(): array
    {
        return [
            'id_producto'   => ['sometimes', 'integer', 'exists:productos,id_producto'],
            'estado'        => ['sometimes', 'string', new Enum(EstadoPieza::class)],
            'buscar'        => ['sometimes', 'string', 'max:100'],
            'solo_alquiler' => ['sometimes', 'boolean'],
            'per_page'      => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function attributes(): array
    {
        return [
            'id_producto' => 'producto',
            'estado'      => 'estado',
            'buscar'      => 'búsqueda',
            'per_page'    => 'resultados por página',
        ];
    }

    public function messages(): array
    {
        return [
            'id_producto.exists' => 'El producto especificado no existe.',
            'estado.Illuminate\Validation\Rules\Enum' => 'El estado proporcionado no es válido.',
        ];
    }
}
