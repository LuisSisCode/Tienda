<?php

namespace App\Http\Requests\Alquiler;

use Illuminate\Foundation\Http\FormRequest;

class AplicarMultaAlquilerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'tipo'   => ['required', 'string', 'in:retraso,danio'],
            'monto'  => ['required', 'numeric', 'min:0.01', 'max:50000'],
            'motivo' => ['sometimes', 'nullable', 'string', 'max:250'],
        ];
    }
}
