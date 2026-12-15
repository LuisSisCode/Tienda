<?php

namespace App\Http\Requests\PiezaUnica;

use App\Enums\EstadoPieza;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class UpdatePiezaUnicaRequest extends FormRequest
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
            'codigo_barra' => [
                'sometimes',
                'string',
                'max:50',
                Rule::unique('piezas_unicas', 'codigo_barra')->ignore($this->route('pieza')?->id_pieza, 'id_pieza'),
            ],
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
            'estado' => [
                'sometimes',
                'string',
                Rule::in([
                    EstadoPieza::DISPONIBLE->value,
                    EstadoPieza::RESERVADA->value,
                    EstadoPieza::EN_MANTENIMIENTO->value,
                    EstadoPieza::BAJA->value,
                ]),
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
            'precio_alquiler' => [
                'sometimes',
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
                'sometimes',
                'nullable',
                'string',
                'max:300',
            ],
        ];
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: no se permiten transiciones de estado inválidas.
     * Piezas vendidas o alquiladas no pueden cambiar a disponible directamente.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            if (! $this->has('estado')) {
                return;
            }

            $pieza        = $this->route('pieza');
            $nuevoEstado  = $this->input('estado');

            if (! $pieza) {
                return;
            }

            $estadoActual = $pieza->estado?->value;

            // Estados bloqueados: no se puede cambiar el estado de estas piezas manualmente
            $estadosBloqueados = [
                EstadoPieza::VENDIDA->value,
                EstadoPieza::ALQUILADA->value,
            ];

            if (in_array($estadoActual, $estadosBloqueados, true)) {
                $validator->errors()->add(
                    'estado',
                    "No se puede cambiar el estado de una pieza que está actualmente en estado \"{$estadoActual}\". Este cambio se realiza automáticamente por el sistema."
                );
            }

            // Estados destino prohibidos: no se puede forzar manualmente vendida ni alquilada
            $estadosDestinoProhibidos = [
                EstadoPieza::VENDIDA->value,
                EstadoPieza::ALQUILADA->value,
            ];

            if (in_array($nuevoEstado, $estadosDestinoProhibidos, true)) {
                $validator->errors()->add(
                    'estado',
                    "El estado \"{$nuevoEstado}\" no puede ser asignado manualmente. Las transiciones a \"alquilada\" o \"vendida\" son gestionadas exclusivamente por los módulos de Alquileres y Ventas."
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
            'codigo_barra.unique'           => 'Este código de barras ya está registrado en otra pieza.',
            'color.regex'                   => 'El :attribute contiene caracteres no permitidos.',
            'fecha_ingreso.before_or_equal' => 'La :attribute no puede ser una fecha futura.',
            'precio_venta.min'              => 'El :attribute debe ser mayor a cero.',
            'precio_alquiler.min'           => 'El :attribute debe ser mayor a cero.',
        ];
    }
}
