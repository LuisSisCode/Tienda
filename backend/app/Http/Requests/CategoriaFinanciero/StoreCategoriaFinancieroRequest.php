<?php

namespace App\Http\Requests\CategoriaFinanciero;

use App\Enums\ClasificacionGasto;
use App\Enums\TipoMovimientoFin;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class StoreCategoriaFinancieroRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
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
        return [
            'nombre' => [
                'required',
                'string',
                'min:2',
                'max:60',
                'unique:categoria_financiero,nombre',
            ],
            'descripcion' => [
                'nullable',
                'string',
                'max:255',
            ],
            'tipo' => [
                'required',
                'string',
                new Enum(TipoMovimientoFin::class),
            ],
            'clasificacion' => [
                'required_if:tipo,egreso',
                'nullable',
                'string',
                new Enum(ClasificacionGasto::class),
            ],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->filled('nombre')) {
            $this->merge(['nombre' => trim($this->nombre)]);
        }
        if ($this->input('tipo') === 'ingreso' || $this->input('clasificacion') === '') {
            $this->merge(['clasificacion' => null]);
        }
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: clasificacion solo aplica para tipo 'egreso'.
     * Si tipo = 'ingreso', clasificacion debe ser null.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $tipo           = $this->input('tipo');
            $clasificacion  = $this->input('clasificacion');

            if ($tipo === TipoMovimientoFin::INGRESO->value && ! is_null($clasificacion)) {
                $validator->errors()->add(
                    'clasificacion',
                    'La clasificación solo aplica para categorías de tipo egreso.'
                );
            }
        });
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'nombre'        => 'nombre de la categoría',
            'tipo'          => 'tipo de movimiento',
            'clasificacion' => 'clasificación',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre.unique' => 'Ya existe una categoría financiera con este nombre.',
            'clasificacion.required_if' => 'La clasificación contable es obligatoria para categorías de egreso (corriente, no_corriente o retiro_personal).',
            'tipo.Illuminate\Validation\Rules\Enum' => 'El tipo debe ser "ingreso" o "egreso".',
            'clasificacion.Illuminate\Validation\Rules\Enum' => 'La clasificación debe ser "corriente", "no_corriente" o "retiro_personal".',
        ];
    }
}
