<?php

namespace App\Http\Requests\CategoriaFinanciero;

use App\Enums\ClasificacionGasto;
use App\Enums\TipoMovimientoFin;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class IndexCategoriaFinancieroRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'tipo'          => ['sometimes', 'nullable', 'string', new Enum(TipoMovimientoFin::class)],
            'clasificacion' => ['sometimes', 'nullable', 'string', new Enum(ClasificacionGasto::class)],
            'buscar'        => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

}