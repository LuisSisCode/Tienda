<?php

namespace App\Http\Requests\Venta;

use Illuminate\Foundation\Http\FormRequest;

class StoreVentaRequest extends FormRequest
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
            'id_metodo_pago' => [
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
            'pagos.*.id_metodo_pago' => [
                'required_with:pagos',
                'integer',
                'exists:metodo_pago,id_metodo_p',
            ],
            'pagos.*.monto' => [
                'required_with:pagos',
                'numeric',
                'min:0.01',
            ],
            'descuento' => [
                'sometimes',
                'numeric',
                'min:0',
                'max:9999.99', // Alineado con decimal(7,2) de subtotal/total. La validación descuento ≤ subtotal real la hace VentaService.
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
            'cliente_nombre' => [
                'nullable',
                'string',
                'max:150',
            ],
            'detalles' => [
                'required',
                'array',
                'min:1',
            ],
            'detalles.*.id_variante' => [
                'nullable',
                'integer',
                'exists:variantes_producto,id_variante',
            ],
            'detalles.*.id_pieza' => [
                'nullable',
                'integer',
                'exists:piezas_unicas,id_pieza',
            ],
            'detalles.*.cantidad' => [
                'required',
                'integer',
                'min:1',
                'max:9999',
            ],
        ];
    }

    /**
     * Lógica de validación cruzada y reglas de integridad de negocio avanzadas.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $detalles = $this->input('detalles', []);
            $variantesVistas = [];
            $piezasVistas = [];

            foreach ($detalles as $index => $item) {
                $idVariante = $item['id_variante'] ?? null;
                $idPieza = $item['id_pieza'] ?? null;

                // 1. Validar exclusión mutua estricta
                if (!empty($idVariante) && !empty($idPieza)) {
                    $validator->errors()->add(
                        "detalles.{$index}",
                        "La línea {$index} no puede contener una variante de producto y una pieza única simultáneamente."
                    );
                }

                // 2. Validar que al menos uno esté presente
                if (empty($idVariante) && empty($idPieza)) {
                    $validator->errors()->add(
                        "detalles.{$index}",
                        "La línea {$index} debe especificar una variante de producto o una pieza única."
                    );
                }

                // 3. Validar duplicados de variantes en la misma boleta
                if (!empty($idVariante)) {
                    if (in_array($idVariante, $variantesVistas)) {
                        $validator->errors()->add(
                            "detalles.{$index}.id_variante",
                            "La variante seleccionada en la línea {$index} ya está incluida en otra línea. Consolide las cantidades."
                        );
                    } else {
                        $variantesVistas[] = $idVariante;
                    }
                }

                // 4. Validar duplicados de piezas en la misma boleta
                if (!empty($idPieza)) {
                    if (in_array($idPieza, $piezasVistas)) {
                        $validator->errors()->add(
                            "detalles.{$index}.id_pieza",
                            "La pieza única seleccionada en la línea {$index} ya está incluida en otra línea."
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
            'id_metodo_pago' => 'método de pago',
            'descuento'      => 'descuento',
            'detalles'       => 'detalles de la venta',
            'detalles.*.id_variante' => 'variante de producto',
            'detalles.*.id_pieza'    => 'pieza única',
            'detalles.*.cantidad'    => 'cantidad',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'id_metodo_pago.exists' => 'El método de pago seleccionado no existe.',
            'detalles.required'     => 'Debe incluir al menos un producto/pieza en los detalles de la venta.',
        ];
    }
}
