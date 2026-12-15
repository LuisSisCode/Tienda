<?php

namespace App\Http\Requests\Caja;

use Illuminate\Foundation\Http\FormRequest;

class RegistrarMovimientoCajaRequest extends FormRequest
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
            'tipo'               => ['required', 'string', 'in:entrada,salida'],
            // max:99999.99 es un límite de negocio intencional (MEDIO-3B): se busca prevenir
            // retiros o ingresos manuales de gran magnitud en un solo movimiento.
            // Si el negocio necesita superar Bs 99,999 en un solo movimiento, actualizar aquí.
            'monto'              => ['required', 'numeric', 'gt:0', 'max:99999.99'],
            'concepto'           => ['required', 'string', 'min:3', 'max:255'],
            'numero_comprobante' => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * Nombres personalizados de atributos.
     */
    public function attributes(): array
    {
        return [
            'tipo'               => 'tipo de movimiento (entrada o salida)',
            'monto'              => 'monto del movimiento',
            'concepto'           => 'concepto o descripción',
            'numero_comprobante' => 'número de comprobante',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'tipo.in'     => 'El tipo de movimiento debe ser "entrada" o "salida".',
            'monto.gt'    => 'El monto debe ser un valor positivo mayor a cero.',
            'monto.max'   => 'El monto excede el límite máximo permitido por transacción.',
            'concepto.min'=> 'El concepto debe tener al menos :min caracteres.',
        ];
    }
}
