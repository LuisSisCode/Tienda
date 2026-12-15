<?php

namespace App\Http\Requests\PiezaUnica;

use App\Enums\EstadoPieza;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class StorePiezaUnicaRequest extends FormRequest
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
            'codigo_barra' => [
                'nullable',
                'string',
                'max:50',
                'unique:piezas_unicas,codigo_barra', // Código único global entre piezas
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
                'regex:/^[\pL\s\d\-\/]+$/u',
            ],
            'estado' => [
                'sometimes',
                'string',
                new Enum(EstadoPieza::class),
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
            'precio_alquiler' => [
                'nullable',
                'numeric',
                'min:0.01',
                'max:9999.99',
            ],
            'fecha_ingreso' => [
                'sometimes',
                'nullable',
                'date',
                'before_or_equal:today',
            ],
            'notas' => [
                'nullable',
                'string',
                'max:300',
            ],
        ];
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: al crear una pieza, solo puede iniciar en estado 'disponible'.
     * Si permite_alquiler=true en el producto → precio_alquiler recomendado.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $estado = $this->input('estado');

            // Solo puede crearse en estado disponible o en_mantenimiento
            $estadosIniciales = [
                EstadoPieza::DISPONIBLE->value,
                EstadoPieza::EN_MANTENIMIENTO->value,
            ];

            if ($estado && ! in_array($estado, $estadosIniciales, true)) {
                $validator->errors()->add(
                    'estado',
                    'Al registrar una pieza nueva, el estado debe ser "disponible" o "en_mantenimiento".'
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
            'id_producto'     => 'producto',
            'codigo_barra'    => 'código de barras',
            'talla'           => 'talla',
            'color'           => 'color',
            'estado'          => 'estado de la pieza',
            'precio_venta'    => 'precio de venta',
            'precio_alquiler' => 'precio de alquiler',
            'fecha_ingreso'   => 'fecha de ingreso',
            'notas'           => 'notas',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_producto.exists'    => 'El producto seleccionado no existe.',
            'codigo_barra.unique'   => 'Este código de barras ya está registrado en otra pieza.',
            'color.regex'           => 'El :attribute contiene caracteres no permitidos.',
            'fecha_ingreso.before_or_equal' => 'La :attribute no puede ser una fecha futura.',
            'precio_venta.min'      => 'El :attribute debe ser mayor a cero.',
            'precio_alquiler.min'   => 'El :attribute debe ser mayor a cero.',
        ];
    }
}
