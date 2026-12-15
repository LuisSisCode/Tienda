<?php

namespace App\Http\Requests\Auditoria;

use Illuminate\Foundation\Http\FormRequest;

class IndexAuditoriaRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // check_permission:Configuracion,puede_ver ya protege la ruta.
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'id_usuario'     => ['sometimes', 'nullable', 'integer', 'exists:usuarios,id_usuario'],
            'tabla_afectada' => ['sometimes', 'nullable', 'string', 'max:100'],
            'accion'         => ['sometimes', 'nullable', 'string', 'max:50'],
            'fecha_desde'    => ['sometimes', 'nullable', 'date'],
            'fecha_hasta'    => ['sometimes', 'nullable', 'date', 'after_or_equal:fecha_desde'],
            'buscar'         => ['sometimes', 'nullable', 'string', 'max:100'],
            'per_page'       => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100'],
            'sort_by'        => ['sometimes', 'nullable', 'string', 'in:fecha,tabla_afectada,accion'],
            'sort_dir'       => ['sometimes', 'nullable', 'string', 'in:asc,desc,ASC,DESC'],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'id_usuario'     => 'usuario',
            'tabla_afectada' => 'tabla afectada',
            'accion'         => 'acción',
            'fecha_desde'    => 'fecha de inicio',
            'fecha_hasta'    => 'fecha de fin',
            'buscar'         => 'término de búsqueda',
            'per_page'       => 'registros por página',
            'sort_by'        => 'ordenar por',
            'sort_dir'       => 'dirección de ordenamiento',
        ];
    }
}
