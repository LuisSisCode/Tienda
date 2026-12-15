<?php

namespace App\Http\Requests\Public;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class CatalogoFiltrosRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'inventario' => ['nullable', 'string', 'max:100'],
            'categoria' => ['nullable', 'string', 'max:100'],
            'buscar' => ['nullable', 'string', 'max:100'],
            'limite' => ['nullable', 'integer', 'min:1', 'max:48'],
        ];
    }

    public function messages(): array
    {
        return [
            'inventario.string' => 'El campo inventario debe ser una cadena de texto.',
            'inventario.max' => 'El campo inventario no debe superar los 100 caracteres.',
            'categoria.string' => 'El campo categoría debe ser una cadena de texto.',
            'categoria.max' => 'El campo categoría no debe superar los 100 caracteres.',
            'buscar.string' => 'El campo buscar debe ser una cadena de texto.',
            'buscar.max' => 'El campo buscar no debe superar los 100 caracteres.',
            'limite.integer' => 'El límite debe ser un número entero.',
            'limite.min' => 'El límite mínimo permitido es 1.',
            'limite.max' => 'El límite máximo permitido es 48.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'Los parámetros de consulta proporcionados no son válidos.',
            'errors' => $validator->errors(),
        ], 422));
    }

    /**
     * Obtiene el parámetro de búsqueda escapando caracteres comodín SQL (% y _).
     */
    public function getBuscarSanitizado(): ?string
    {
        $buscar = $this->query('buscar');
        if (!is_string($buscar) || trim($buscar) === '') {
            return null;
        }

        return addcslashes(trim($buscar), '%_\\');
    }
}
