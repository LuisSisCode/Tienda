<?php

namespace App\Http\Requests\Color;

use Illuminate\Foundation\Http\FormRequest;

class StoreColorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('codigo_hex') && !empty($this->codigo_hex)) {
            $hex = trim((string) $this->codigo_hex);
            if ($hex !== '' && !str_starts_with($hex, '#')) {
                $hex = '#' . $hex;
            }
            $this->merge(['codigo_hex' => $hex]);
        }
    }

    public function rules(): array
    {
        return [
            'nombre'     => ['required', 'string', 'max:50'],
            'codigo_hex' => ['nullable', 'string', 'max:7', 'regex:/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'nombre.required'  => 'El nombre del color es obligatorio.',
            'nombre.string'    => 'El nombre del color debe ser texto.',
            'nombre.max'       => 'El nombre del color no puede superar los 50 caracteres.',
            'codigo_hex.regex' => 'El código hexadecimal debe tener un formato válido (ej. #E31E24 o #FFF).',
            'codigo_hex.max'   => 'El código hexadecimal no puede tener más de 7 caracteres.',
        ];
    }
}
