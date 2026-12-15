<?php

namespace App\Http\Requests\MetodoPago;

use Illuminate\Foundation\Http\FormRequest;

class StoreMetodoPagoRequest extends FormRequest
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
                'unique:metodo_pago,nombre',
                'regex:/^[\pL\s\d\-\.\/]+$/u', // Letras, números, espacios, guiones, puntos y barras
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
            'nombre.unique' => 'Ya existe un método de pago con este nombre.',
            'nombre.regex'  => 'El :attribute solo puede contener letras, números, espacios, guiones, puntos y barras.',
        ];
    }
}