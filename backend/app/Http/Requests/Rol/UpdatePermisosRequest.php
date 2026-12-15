<?php

namespace App\Http\Requests\Rol;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePermisosRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'permisos' => [
                'required',
                'array',
                'min:1',
            ],
            'permisos.*.id_modulo' => [
                'required',
                'integer',
                'exists:modulos,id_modulo',
                'distinct', // No se puede repetir el mismo módulo en el array
            ],
            'permisos.*.puede_ver' => [
                'required',
                'boolean',
            ],
            'permisos.*.puede_crear' => [
                'required',
                'boolean',
            ],
            'permisos.*.puede_editar' => [
                'required',
                'boolean',
            ],
            'permisos.*.puede_eliminar' => [
                'required',
                'boolean',
            ],
            'permisos.*.puede_revertir' => [
                'sometimes',
                'boolean',
            ],
        ];
    }

    /**
     * Lógica de validación personalizada adicional.
     * Regla de negocio: si puede_crear/editar/eliminar → debe poder ver.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $permisos = $this->input('permisos', []);

            foreach ($permisos as $index => $permiso) {
                $puedeVer      = (bool) ($permiso['puede_ver']      ?? false);
                $puedeCrear    = (bool) ($permiso['puede_crear']    ?? false);
                $puedeEditar   = (bool) ($permiso['puede_editar']   ?? false);
                $puedeEliminar = (bool) ($permiso['puede_eliminar'] ?? false);

                if (($puedeCrear || $puedeEditar || $puedeEliminar) && ! $puedeVer) {
                    $validator->errors()->add(
                        "permisos.{$index}.puede_ver",
                        'Si se otorgan permisos de crear, editar o eliminar, el permiso de ver es obligatorio.'
                    );
                }
            }
        });
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'permisos'                  => 'permisos',
            'permisos.*.id_modulo'      => 'módulo',
            'permisos.*.puede_ver'      => 'puede ver',
            'permisos.*.puede_crear'    => 'puede crear',
            'permisos.*.puede_editar'   => 'puede editar',
            'permisos.*.puede_eliminar' => 'puede eliminar',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'permisos.required'                => 'Debe enviar al menos un permiso para actualizar.',
            'permisos.*.id_modulo.exists'      => 'El módulo especificado no existe.',
            'permisos.*.id_modulo.distinct'    => 'No se puede repetir el mismo módulo en la lista de permisos.',
            'permisos.*.puede_ver.boolean'     => 'El campo :attribute debe ser verdadero o falso.',
            'permisos.*.puede_crear.boolean'   => 'El campo :attribute debe ser verdadero o falso.',
            'permisos.*.puede_editar.boolean'  => 'El campo :attribute debe ser verdadero o falso.',
            'permisos.*.puede_eliminar.boolean'=> 'El campo :attribute debe ser verdadero o falso.',
        ];
    }
}
