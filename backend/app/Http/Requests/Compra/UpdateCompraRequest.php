<?php

namespace App\Http\Requests\Compra;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCompraRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->esAdministrador() ?? false;
    }

    public function rules(): array
    {
        return [
            'fecha_compra'                     => ['sometimes', 'date', 'before_or_equal:today 23:59:59'],
            'metodo_pago'                      => ['sometimes', 'string', Rule::in(['Efectivo', 'Transferencia', 'Tarjeta', 'Crédito Proveedor', 'Crédito', 'Otro'])],
            'fuente_fondos'                    => ['sometimes', 'string', Rule::in(['caja', 'capital_propio', 'credito_proveedor'])],
            'notas'                            => ['nullable', 'string', 'max:500'],
            'detalles'                         => ['sometimes', 'array'],
            'detalles.*.id_detalle_compra'     => ['required', 'integer', 'exists:detalle_compras,id_detalle_compra'],
            'detalles.*.cantidad'              => ['sometimes', 'integer', 'min:1'],
            'detalles.*.precio_compra_unitario'=> ['sometimes', 'numeric', 'min:0.01'],
        ];
    }
}
