<?php

namespace App\Http\Requests\MetodoPago;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMetodoPagoRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Normaliza el nombre ANTES de validar 'unique', para evitar duplicados
     * por espacios extra (ej. "Efectivo " vs "Efectivo").
     */
    protected function prepareForValidation(): void
    {
        if ($this->filled('nombre')) {
            $this->merge(['nombre' => trim($this->nombre)]);
        }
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
                'max:40',
                Rule::unique('metodo_pago', 'nombre')->ignore($this->route('id'), 'id_metodo_p'),
                'regex:/^[\pL\s\d\-\.\/]+$/u',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'nombre' => 'nombre del método de pago',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre.unique' => 'Ya existe otro método de pago con este nombre.',
            'nombre.regex'  => 'El :attribute solo puede contener letras, números, espacios, guiones, puntos y barras.',
        ];
    }
}