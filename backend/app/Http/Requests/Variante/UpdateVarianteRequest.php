<?php

namespace App\Http\Requests\Variante;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateVarianteRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     * Usamos 'sometimes' para permitir actualizaciones parciales.
     */
    public function rules(): array
    {
        return [
            'id_talla' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:tallas,id_talla',
            ],
            'id_color' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:colores,id_color',
            ],
            'talla' => [
                'sometimes',
                'nullable',
                'string',
                'max:10',
            ],
            'color' => [
                'sometimes',
                'nullable',
                'string',
                'max:30',
                'regex:/^[\pL\s\d\-\/]+$/u',
            ],
            'codigo_barra' => [
                'sometimes',
                'string',
                'max:50',
                // Ignora la variante actual al verificar unicidad.
                // Usa el modelo inyectado por Route Model Binding para obtener el ID real.
                Rule::unique('variantes_producto', 'codigo_barra')
                    ->ignore($this->route('variante')?->id_variante, 'id_variante'),
            ],
            'stock_actual' => [
                'sometimes',
                'integer',
                'min:0',
                'max:9999',
            ],
            'precio_compra' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'precio_venta' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'activo' => [
                'sometimes',
                'boolean',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'talla'        => 'talla',
            'color'        => 'color',
            'codigo_barra' => 'código de barras',
            'stock_actual' => 'stock actual',
            'precio_venta' => 'precio de venta',
            'activo'       => 'estado activo',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'codigo_barra.unique' => 'Este código de barras ya está registrado en otra variante.',
            'color.regex'         => 'El :attribute contiene caracteres no permitidos.',
            'precio_venta.min'    => 'El :attribute debe ser mayor a cero.',
            'stock_actual.max'    => 'El :attribute no puede superar 9,999 unidades.',
        ];
    }
}
