<?php

namespace App\Http\Requests\Producto;

use App\Enums\TipoManejoProducto;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

/**
 * Valida y sanitiza los parámetros de la query string para el listado de productos.
 *
 * Sin este FormRequest, el controlador leía directamente de $request con
 * múltiples 'filled()', 'has()', 'integer()', etc. — lógica de presentación
 * mezclada con acceso a datos sin validación formal.
 */
class IndexProductoRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'buscar'           => ['sometimes', 'nullable', 'string', 'max:100'],
            'id_categoria'     => ['sometimes', 'nullable', 'integer', 'exists:categoria_inventarios,id_categoria'],
            'id_inventario'    => ['sometimes', 'nullable', 'integer', 'exists:inventarios,id_inventario'],
            'id_marca'         => ['sometimes', 'nullable', 'integer', 'exists:marca_p,id_marca'],
            'tipo_manejo'      => ['sometimes', 'nullable', 'string', new Enum(TipoManejoProducto::class)],
            'activo'           => ['sometimes', 'nullable', 'boolean'],
            'permite_alquiler' => ['sometimes', 'nullable', 'boolean'],
            'sort_by'          => [
                'sometimes',
                'nullable',
                'string',
                'in:nombre_p,precio_venta_base,precio_alquiler_base,creado_en,activo',
            ],
            'sort_dir'         => ['sometimes', 'nullable', 'string', 'in:asc,desc'],
            'per_page'         => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100'],
            'page'             => ['sometimes', 'nullable', 'integer', 'min:1'],
        ];
    }

    public function attributes(): array
    {
        return [
            'buscar'           => 'búsqueda',
            'id_categoria'     => 'categoría',
            'id_inventario'    => 'línea de inventario',
            'tipo_manejo'      => 'tipo de manejo',
            'activo'           => 'estado activo',
            'permite_alquiler' => 'permite alquiler',
            'sort_by'          => 'campo de ordenamiento',
            'sort_dir'         => 'dirección de ordenamiento',
            'per_page'         => 'resultados por página',
            'page'             => 'página',
        ];
    }

    public function messages(): array
    {
        return [
            'id_categoria.exists' => 'La categoría especificada no existe.',
            'sort_by.in'          => 'El campo de ordenamiento no es válido.',
            'sort_dir.in'         => 'La dirección debe ser "asc" o "desc".',
        ];
    }
}
