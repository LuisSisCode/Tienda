<?php

namespace App\Http\Requests\CategoriaFinanciero;

use App\Enums\ClasificacionGasto;
use App\Enums\TipoMovimientoFin;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class UpdateCategoriaFinancieroRequest extends FormRequest
{
    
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
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     * Usamos 'sometimes' para actualizaciones parciales.
     */
    public function rules(): array
    {
        return [
            'nombre' => [
                'sometimes',
                'string',
                'min:2',
                'max:60',
                // Ignora el registro actual al verificar unicidad
                Rule::unique('categoria_financiero', 'nombre')->ignore($this->route('categoria_financiera')?->id_movimiento, 'id_movimiento'),
            ],
            'descripcion' => [
                'nullable',
                'string',
                'max:255',
            ],
            'tipo' => [
                'sometimes',
                'string',
                new Enum(TipoMovimientoFin::class),
            ],
            'clasificacion' => [
                'sometimes',
                'required_if:tipo,egreso',
                'nullable',
                'string',
                new Enum(ClasificacionGasto::class),
            ],
        ];
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: clasificacion solo aplica para tipo 'egreso'.
     * Evalúa combinando el valor enviado con el existente en BD.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            // Si hay errores previos, no continuamos
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $categoria  = $this->route('categoria_financiera');
            $tipoFinal  = $this->input('tipo', $categoria?->tipo?->value);
            $clasifFinal = $this->has('clasificacion') ? $this->input('clasificacion') : $categoria?->clasificacion?->value;

            if ($tipoFinal === TipoMovimientoFin::EGRESO->value && empty($clasifFinal)) {
                $validator->errors()->add(
                    'clasificacion',
                    'La clasificación contable es obligatoria para categorías de egreso (corriente, no_corriente o retiro_personal).'
                );
            }

            if ($tipoFinal === TipoMovimientoFin::INGRESO->value && ! is_null($clasifFinal)) {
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
            'nombre.unique' => 'Ya existe otra categoría financiera con este nombre.',
            'clasificacion.required_if' => 'La clasificación contable es obligatoria para categorías de egreso (corriente, no_corriente o retiro_personal).',
            'tipo.Illuminate\Validation\Rules\Enum' => 'El tipo debe ser "ingreso" o "egreso".',
            'clasificacion.Illuminate\Validation\Rules\Enum' => 'La clasificación debe ser "corriente", "no_corriente" o "retiro_personal".',
        ];
    }
}
