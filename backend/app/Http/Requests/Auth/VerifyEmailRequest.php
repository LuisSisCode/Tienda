<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class VerifyEmailRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'correo' => 'required|email|max:150',
            'codigo' => 'required|string|size:6',
        ];
    }

    public function getCorreo(): string
    {
        return strtolower(trim((string) $this->input('correo')));
    }

    public function getCodigo(): string
    {
        return trim((string) $this->input('codigo'));
    }
}
