<?php

namespace App\Http\Requests\Cliente;

use Illuminate\Foundation\Http\FormRequest;

class StoreClienteRequest extends FormRequest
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
            'nombre' => [
                'required',
                'string',
                'min:2',
                'max:120',
                'regex:/^[\pL\s\'\-\.]+$/u', // Letras unicode, espacios, apóstrofes, guiones y puntos
            ],
            'telefono' => [
                'nullable',
                'string',
                'max:20',
                'regex:/^\+?[\d\s\-\(\)]{7,20}$/', // Formato internacional: +58 412-555-0000
            ],
            'cedula_i' => [
                'nullable',
                'string',
                'max:20',
                'unique:clientes,cedula_i',
                'regex:/^[VEJGPvejgp]?[\-]?\d{5,10}$/', // Cédula venezolana: V-12345678
            ],
            'direccion' => [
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
            'nombre'   => 'nombre del cliente',
            'telefono' => 'número de teléfono',
            'cedula_i' => 'cédula de identidad',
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
            'cedula_i.unique' => 'Ya existe un cliente registrado con esta :attribute.',
        ];
    }
}
