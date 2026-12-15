<?php

namespace App\Http\Requests\Variante;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Valida los parámetros de filtrado para el listado de variantes.
 *
 * Todos los inputs del query-string pasan por aquí antes de
 * llegar al Service o al Query Builder.
 */
class IndexVarianteRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Reglas de validación para los filtros del listado.
     */
    public function rules(): array
    {
        return [
            'id_producto' => [
                'sometimes',
                'integer',
                'min:1',
                'exists:productos,id_producto',
            ],
            'activo' => [
                'sometimes',
                'boolean',
            ],
            'buscar' => [
                'sometimes',
                'string',
                'max:100',
            ],
            'stock_bajo' => [
                'sometimes',
                'boolean',
            ],
            'per_page' => [
                'sometimes',
                'integer',
                'min:1',
                'max:100', // Protección contra DoS por paginación masiva
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'id_producto' => 'producto',
            'activo'      => 'estado activo',
            'buscar'      => 'término de búsqueda',
            'stock_bajo'  => 'filtro stock bajo',
            'per_page'    => 'elementos por página',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_producto.exists'  => 'El producto especificado no existe.',
            'per_page.max'        => 'No se pueden solicitar más de 100 elementos por página.',
            'buscar.max'          => 'El término de búsqueda no puede superar 100 caracteres.',
        ];
    }
}
