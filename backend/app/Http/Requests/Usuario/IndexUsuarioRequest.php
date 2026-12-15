<?php

namespace App\Http\Requests\Usuario;

use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class IndexUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // check_permission:Usuarios,puede_ver ya protege la ruta.
    }

    public function rules(): array
    {
        return [
            'estado'   => ['sometimes', 'string', new Enum(EstadoUsuario::class)],
            'buscar'   => ['sometimes', 'string', 'max:100'],
            'sort_by'  => ['sometimes', 'string', 'in:nombre,apellidos,correo,creado_en,estado'],
            'sort_dir' => ['sometimes', 'string', 'in:asc,desc'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}