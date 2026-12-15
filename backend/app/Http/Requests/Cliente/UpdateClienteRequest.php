<?php

namespace App\Http\Requests\Cliente;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateClienteRequest extends FormRequest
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
            'nombre' => [
                'sometimes',
                'string',
                'min:2',
                'max:120',
                'regex:/^[\pL\s\'\-\.]+$/u',
            ],
            'telefono' => [
                'sometimes',
                'nullable',
                'string',
                'max:20',
                'regex:/^\+?[\d\s\-\(\)]{7,20}$/',
            ],
            'cedula_i' => [
                'sometimes',
                'nullable',
                'string',
                'max:20',
                // Rule::unique con ->ignore() es la forma robusta y recomendada por Laravel
                Rule::unique('clientes', 'cedula_i')->ignore($this->route('id'), 'id_cliente'),
                'regex:/^[VEJGPvejgp]?[\-]?\d{5,10}$/',
            ],
            'direccion' => [
                'sometimes',
                'nullable',
                'string',
                'max:200',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'nombre'    => 'nombre del cliente',
            'telefono'  => 'número de teléfono',
            'cedula_i'  => 'cédula de identidad',
            'direccion' => 'dirección',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre.regex'    => 'El :attribute solo puede contener letras, espacios, apóstrofes, guiones y puntos.',
            'telefono.regex'  => 'El :attribute no tiene un formato válido (ej: +58 412-555-0000).',
            'cedula_i.regex'  => 'La :attribute no tiene un formato válido (ej: V-12345678).',
            'cedula_i.unique' => 'Ya existe otro cliente registrado con esta :attribute.',
        ];
    }
}
