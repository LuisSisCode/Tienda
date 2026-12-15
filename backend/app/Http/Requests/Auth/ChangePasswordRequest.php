<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class ChangePasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $user = $this->user();
        $isFirstAccess = $user && !$user->password_changed;

        return [
            'contrasena_actual' => $isFirstAccess ? 'nullable|string' : 'required|string',
            'nueva_contrasena'  => 'required|string|min:12|max:128',
        ];
    }

    public function messages(): array
    {
        return [
            'contrasena_actual.required' => 'Debe ingresar su contraseña actual.',
            'nueva_contrasena.required'  => 'Debe ingresar una nueva contraseña.',
            'nueva_contrasena.min'       => 'La nueva contraseña debe tener al menos 12 caracteres.',
            'nueva_contrasena.max'       => 'La nueva contraseña no puede exceder 128 caracteres.',
        ];
    }
}
