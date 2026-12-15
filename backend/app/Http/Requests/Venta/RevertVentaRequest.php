<?php

namespace App\Http\Requests\Venta;

use Illuminate\Foundation\Http\FormRequest;

class RevertVentaRequest extends FormRequest
{
    /**
     * La autorización se maneja en tres capas:
     * 1. Middleware check_permission:Ventas,puede_revertir en la ruta.
     * 2. $this->authorize('revert', $venta) en el controlador (VentaPolicy).
     * 3. ReversionVentaService verifica el estado de la venta (defensa en profundidad).
     *
     * No se replica la verificación de rol aquí para evitar triple
     * fuente de verdad y acoplamiento al nombre hardcodeado del rol.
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
            'motivo' => [
                'required',
                'string',
                'min:5',
                'max:250',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'motivo' => 'motivo de anulación',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'motivo.required' => 'El motivo de la anulación es obligatorio.',
            'motivo.min'      => 'El motivo debe tener al menos 5 caracteres.',
            'motivo.max'      => 'El motivo no puede exceder los 250 caracteres.',
        ];
    }
}
