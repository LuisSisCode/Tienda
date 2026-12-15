<?php

namespace App\Http\Requests\Alquiler;

use App\Enums\TipoGarantia;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class StoreAlquilerRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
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
            'id_cliente' => [
                'required',
                'integer',
                'exists:clientes,id_cliente',
            ],
            'id_metodo_p' => [
                'required_without:pagos',
                'nullable',
                'integer',
                'exists:metodo_pago,id_metodo_p',
            ],
            'pagos' => [
                'sometimes',
                'array',
                'min:1',
            ],
            'pagos.*.id_metodo_p' => [
                'required_with:pagos',
                'integer',
                'exists:metodo_pago,id_metodo_p',
            ],
            'pagos.*.monto' => [
                'required_with:pagos',
                'numeric',
                'min:0.01',
            ],
            'fecha_devolucion_estimada' => [
                'required',
                'date',
                'after:today',
            ],
            // Garantía
            'garantia' => [
                'required',
                'array',
            ],
            'garantia.tipo' => [
                'required',
                'string',
                new Enum(TipoGarantia::class),
            ],
            'garantia.monto' => [
                'required_if:garantia.tipo,efectivo,otro',
                'nullable',
                'numeric',
                'min:0',
                'max:99999.99',
            ],
            'garantia.detalle' => [
                'nullable',
                'string',
                'max:200',
            ],
            'monto_recibido' => [
                'nullable',
                'numeric',
                'min:0',
            ],
            'cambio' => [
                'nullable',
                'numeric',
                'min:0',
            ],
            // Detalles del Alquiler
            'detalles' => [
                'required',
                'array',
                'min:1',
            ],
            'detalles.*.id_pieza' => [
                'required',
                'integer',
                'exists:piezas_unicas,id_pieza',
            ],
            'detalles.*.condicion_entrega' => [
                'nullable',
                'string',
                'max:200',
            ],
        ];
    }

    /**
     * Lógica de validación cruzada avanzada.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $detalles = $this->input('detalles', []);
            $piezasVistas = [];

            foreach ($detalles as $index => $item) {
                $idPieza = $item['id_pieza'] ?? null;

                if (!empty($idPieza)) {
                    // Validar duplicados de piezas en el mismo alquiler
                    if (in_array($idPieza, $piezasVistas)) {
                        $validator->errors()->add(
                            "detalles.{$index}.id_pieza",
                            "La pieza única seleccionada en la línea {$index} ya está incluida en este alquiler."
                        );
                    } else {
                        $piezasVistas[] = $idPieza;
                    }
                }
            }
        });
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'id_cliente'                => 'cliente',
            'id_metodo_p'               => 'método de pago',
            'fecha_devolucion_estimada' => 'fecha de devolución estimada',
            'garantia'                  => 'garantía',
            'garantia.tipo'             => 'tipo de garantía',
            'garantia.monto'            => 'monto de garantía',
            'garantia.detalle'          => 'detalle de garantía',
            'detalles'                  => 'prendas a alquilar',
            'detalles.*.id_pieza'       => 'pieza única',
            'detalles.*.condicion_entrega'=> 'condición de entrega',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_cliente.exists'                 => 'El cliente seleccionado no existe.',
            'id_metodo_p.exists'                => 'El método de pago seleccionado no existe.',
            'fecha_devolucion_estimada.after'   => 'La fecha de devolución estimada debe ser un día posterior a hoy.',
            'garantia.monto.required_if'        => 'El monto es obligatorio cuando el tipo de garantía requiere depósito.',
        ];
    }
}
