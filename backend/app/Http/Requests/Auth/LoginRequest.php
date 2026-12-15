<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'correo'     => 'required|email|max:150',
            'contrasena' => 'required|string|max:128',
        ];
    }

    public function getCorreo(): string
    {
        return strtolower(trim((string) $this->input('correo')));
    }

    public function getContrasena(): string
    {
        return (string) $this->input('contrasena');
    }
}
