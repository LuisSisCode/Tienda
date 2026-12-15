<?php

namespace App\Http\Requests\Configuracion;

use Illuminate\Foundation\Http\FormRequest;

class UpdateConfiguracionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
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
        $clave = $this->route('clave');

        $rules = [
            'valor' => [
                'nullable',
                'string',
                'max:300',
            ],
        ];

        // Reglas de validación específicas según la clave de configuración
        if (in_array($clave, ['instagram', 'facebook', 'tiktok', 'youtube'])) {
            $rules['valor'][] = 'url';
        } elseif ($clave === 'email') {
            $rules['valor'][] = 'email';
        }

        return $rules;
    }

    /**
     * Mensajes de error personalizados en español para una mejor experiencia de usuario.
     */
    public function messages(): array
    {
        $clave = $this->route('clave');
        $nombre = $clave ? str_replace('_', ' ', $clave) : 'valor';

        return [
            'valor.url' => "El enlace de {$nombre} debe ser una dirección URL válida (por ejemplo, https://ejemplo.com).",
            'valor.email' => "El correo electrónico debe ser una dirección de correo válida.",
            'valor.max' => "El campo {$nombre} no puede superar los 300 caracteres.",
            'valor.string' => "El campo {$nombre} debe ser una cadena de texto.",
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        $clave = $this->route('clave');

        return [
            'valor' => $clave ? str_replace('_', ' ', $clave) : 'valor de la configuración',
        ];
    }
}
