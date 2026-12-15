<?php

namespace App\Http\Requests\Usuario;

use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class UpdateUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->filled('correo')) {
            $this->merge(['correo' => strtolower(trim($this->correo))]);
        }
    }

    public function rules(): array
    {
        // Con Route Model Binding, el parámetro de ruta ahora es {usuario}, no {id}.
        $usuarioId = $this->route('usuario')?->id_usuario;

        return [
            'nombre' => [
                'sometimes',
                'string',
                'min:2',
                'max:100',
                'regex:/^[\pL\s\'\-]+$/u',
            ],
            'apellidos' => [
                'sometimes',
                'string',
                'min:2',
                'max:100',
                'regex:/^[\pL\s\'\-]+$/u',
            ],
            'cargo' => [
                'sometimes',
                'string',
                'max:80',
            ],
            'correo' => [
                'sometimes',
                'string',
                'email',
                'max:150',
                "unique:usuarios,correo,{$usuarioId},id_usuario",
            ],
            'estado' => [
                'sometimes',
                'string',
                new Enum(EstadoUsuario::class),
            ],
            'roles' => [
                'sometimes',
                'array',
                'min:1',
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
            'correo.unique'   => 'Ya existe otro usuario registrado con este :attribute.',
            'roles.*.exists'  => 'Uno o más roles seleccionados no son válidos.',
        ];
    }
}