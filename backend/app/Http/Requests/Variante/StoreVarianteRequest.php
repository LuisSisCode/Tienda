<?php

namespace App\Http\Requests\Variante;

use Illuminate\Foundation\Http\FormRequest;

class StoreVarianteRequest extends FormRequest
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
     */
    public function rules(): array
    {
        return [
            'id_producto' => [
                'required',
                'integer',
                'exists:productos,id_producto',
            ],
            'id_talla' => [
                'nullable',
                'integer',
                'exists:tallas,id_talla',
            ],
            'id_color' => [
                'nullable',
                'integer',
                'exists:colores,id_color',
            ],
            'talla' => [
                'nullable',
                'string',
                'max:10',
            ],
            'color' => [
                'nullable',
                'string',
                'max:30',
                'regex:/^[\pL\s\d\-\/]+$/u', // Letras, números, espacios, guiones y barras
            ],
            'codigo_barra' => [
                'nullable',
                'string',
                'max:50',
                'unique:variantes_producto,codigo_barra', // Código de barra único global
            ],
            'stock_actual' => [
                'sometimes',
                'integer',
                'min:0',
                'max:9999',
            ],
            'precio_compra' => [
                'nullable',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'precio_venta' => [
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
     * Lógica de validación adicional.
     * Regla de negocio: al menos talla o color debe estar presente.
     * Una variante debe diferenciarse de alguna manera.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $idTalla = $this->input('id_talla');
            $idColor = $this->input('id_color');
            $talla   = $this->input('talla');
            $color   = $this->input('color');

            if (empty($idTalla) && empty($idColor) && empty(trim((string) $talla)) && empty(trim((string) $color))) {
                $validator->errors()->add(
                    'talla',
                    'La variante debe tener al menos una talla o un color definido.'
                );
            }

            $codigoBarra = $this->input('codigo_barra');
            if (! empty($codigoBarra) && \App\Services\BarcodeService::existeCodigoBarrasGlobal((string) $codigoBarra)) {
                $validator->errors()->add(
                    'codigo_barra',
                    'El código de barras ya está registrado en otro producto, variante o pieza única.'
                );
            }
        });
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'id_producto'   => 'producto',
            'talla'         => 'talla',
            'color'         => 'color',
            'codigo_barra'  => 'código de barras',
            'stock_actual'  => 'stock actual',
            'precio_venta'  => 'precio de venta',
            'activo'        => 'estado activo',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_producto.exists'       => 'El producto seleccionado no existe.',
            'codigo_barra.unique'      => 'Este código de barras ya está registrado en otra variante.',
            'color.regex'              => 'El :attribute contiene caracteres no permitidos.',
            'precio_venta.min'         => 'El :attribute debe ser mayor a cero.',
            'stock_actual.max'         => 'El :attribute no puede superar 9,999 unidades.',
        ];
    }
}
