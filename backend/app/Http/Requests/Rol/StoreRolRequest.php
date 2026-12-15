<?php

namespace App\Http\Requests\Rol;

use Illuminate\Foundation\Http\FormRequest;

class StoreRolRequest extends FormRequest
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
                'max:40',
                'unique:roles,nombre',
                'regex:/^[\pL\s\d\-\_]+$/u', // Letras, números, espacios, guiones y guión bajo
            ],
            'descripcion' => [
                'nullable',
                'string',
                'max:150',
            ],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'nombre'      => 'nombre del rol',
            'descripcion' => 'descripción',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre.unique' => 'Ya existe un rol con este nombre.',
            'nombre.regex'  => 'El :attribute solo puede contener letras, números, espacios, guiones y guiones bajos.',
        ];
    }
}
