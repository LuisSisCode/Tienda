<?php

namespace App\Http\Requests\Usuario;

use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class StoreUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Normaliza el correo ANTES de validar 'unique', para evitar duplicados
     * case-sensitive (ej. Juan@mail.com vs juan@mail.com).
     */
    protected function prepareForValidation(): void
    {
        if ($this->filled('correo')) {
            $this->merge(['correo' => strtolower(trim($this->correo))]);
        }
    }

    public function rules(): array
    {
        return [
            'nombre' => [
                'required',
                'string',
                'min:2',
                'max:100',
                'regex:/^[\pL\s\'\-]+$/u',
            ],
            'apellidos' => [
                'required',
                'string',
                'min:2',
                'max:100',
                'regex:/^[\pL\s\'\-]+$/u',
            ],
            'cargo' => [
                'required',
                'string',
                'max:80',
            ],
            'correo' => [
                'required',
                'string',
                'email',
                'max:150',
                'unique:usuarios,correo',
            ],
            'estado' => [
                'sometimes',
                'string',
                new Enum(EstadoUsuario::class),
            ],
            'roles' => [
                'sometimes',
                'array',
                'size:1',
            ],
            'roles.*' => [
                'integer',
                'exists:roles,id_rol',
            ],
        ];
    }

    public function attributes(): array
    {
        return [
            'nombre'    => 'nombre',
            'apellidos' => 'apellidos',
            'cargo'     => 'cargo',
            'correo'    => 'correo',
            'estado'    => 'estado',
            'roles'     => 'roles',
            'roles.*'   => 'rol',
        ];
    }

    public function messages(): array
    {
        return [
            'nombre.regex'    => 'El :attribute solo puede contener letras, espacios, apóstrofes y guiones.',
            'apellidos.regex' => 'El :attribute solo puede contener letras, espacios, apóstrofes y guiones.',
            'correo.unique'   => 'Ya existe un usuario registrado con este :attribute.',
            'roles.size'      => 'Solo se puede asignar un rol al crear el usuario.',
            'roles.*.exists'  => 'Uno o más roles seleccionados no son válidos.',
        ];
    }
}