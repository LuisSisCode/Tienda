<?php

namespace App\Http\Requests\Producto;

use App\Enums\TipoManejoProducto;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class StoreProductoRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user) {
            return false;
        }

        // Cualquier usuario autorizado a registrar un nuevo producto (Admin o Encargado)
        // puede especificar el precio_compra inicial del producto al crearlo.
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'id_categoria' => [
                'required',
                'integer',
                Rule::exists('categoria_inventarios', 'id_categoria')->where('activo', true),
            ],
            'nombre_p' => [
                'required',
                'string',
                'min:2',
                'max:150',
                'unique:productos,nombre_p',
            ],
            'descripcion' => [
                'nullable',
                'string',
                'max:1000',
            ],
            'tipo_manejo' => [
                'required',
                'string',
                new Enum(TipoManejoProducto::class),
            ],
            'permite_alquiler' => [
                'sometimes',
                'boolean',
            ],
            'precio_compra' => [
                'nullable',
                'numeric',
                'min:0',
                'max:99999.99',
            ],
            'id_marca' => [
                'nullable',
                'integer',
                'exists:marca_p,id_marca',
            ],
            'foto_frente' => [
                'required',
                'image',
                'mimes:jpeg,png,jpg,webp,heic,heif',
                'max:15360',
            ],
            'foto_atras' => [
                'nullable',
                'image',
                'mimes:jpeg,png,jpg,webp,heic,heif',
                'max:15360',
            ],
            'foto_costado' => [
                'nullable',
                'image',
                'mimes:jpeg,png,jpg,webp,heic,heif',
                'max:15360',
            ],
            'foto_detalle' => [
                'nullable',
                'image',
                'mimes:jpeg,png,jpg,webp,heic,heif',
                'max:15360',
            ],
            'precio_venta_base' => [
                'required',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'precio_alquiler_base' => [
                'nullable',
                'numeric',
                'min:0.01',
                'max:9999.99',
            ],
            'stock_minimo' => [
                'exclude_if:tipo_manejo,pieza_unica',
                'required_if:tipo_manejo,stock',
                'integer',
                'min:0',
                'max:99',
            ],
            'activo' => [
                'sometimes',
                'boolean',
            ],
            'variantes' => [
                'sometimes',
                'array',
            ],
            'variantes.*.id_talla' => ['nullable', 'integer', 'exists:tallas,id_talla'],
            'variantes.*.id_color' => ['nullable', 'integer', 'exists:colores,id_color'],
            'variantes.*.talla' => ['nullable', 'string', 'max:10'],
            'variantes.*.color' => ['nullable', 'string', 'max:30'],
            'variantes.*.stock_actual' => ['sometimes', 'integer', 'min:0', 'max:9999'],
            'variantes.*.precio_compra' => ['nullable', 'numeric', 'min:0.01', 'max:99999.99'],
            'variantes.*.precio_venta' => ['nullable', 'numeric', 'min:0.01', 'max:99999.99'],
            'piezas' => [
                'sometimes',
                'array',
            ],
            'piezas.*.id_talla' => ['nullable', 'integer', 'exists:tallas,id_talla'],
            'piezas.*.id_color' => ['nullable', 'integer', 'exists:colores,id_color'],
            'piezas.*.talla' => ['nullable', 'string', 'max:10'],
            'piezas.*.color' => ['nullable', 'string', 'max:30'],
            'piezas.*.estado' => ['sometimes', 'string'],
            'piezas.*.precio_compra' => ['nullable', 'numeric', 'min:0.01', 'max:99999.99'],
            'piezas.*.precio_venta' => ['nullable', 'numeric', 'min:0.01', 'max:99999.99'],
            'piezas.*.precio_alquiler' => ['nullable', 'numeric', 'min:0.01', 'max:9999.99'],
        ];
    }

    /**
     * Prepara los datos antes de la validación.
     * Decodifica variantes o piezas si vienen serializadas como JSON en multipart/form-data.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('variantes') && is_string($this->input('variantes'))) {
            $decoded = json_decode($this->input('variantes'), true);
            if (is_array($decoded)) {
                $this->merge(['variantes' => $decoded]);
            }
        }
        if ($this->has('piezas') && is_string($this->input('piezas'))) {
            $decoded = json_decode($this->input('piezas'), true);
            if (is_array($decoded)) {
                $this->merge(['piezas' => $decoded]);
            }
        }
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: si permite_alquiler=true → precio_alquiler_base es obligatorio.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $permiteAlquiler    = $this->boolean('permite_alquiler', false);
            $precioAlquilerBase = $this->input('precio_alquiler_base');
            // Regla: permite_alquiler=true requiere precio_alquiler_base
            if ($permiteAlquiler && (is_null($precioAlquilerBase) || (float) $precioAlquilerBase <= 0)) {
                $validator->errors()->add(
                    'precio_alquiler_base',
                    'El precio base de alquiler es obligatorio cuando el producto permite alquiler.'
                );
            }

            // Regla de negocio: precio_compra debe ser menor que precio_venta_base
            $precioCompra    = $this->input('precio_compra');
            $precioVentaBase = $this->input('precio_venta_base');

            if (! is_null($precioCompra) && (float) $precioCompra > 0
                && ! is_null($precioVentaBase) && (float) $precioVentaBase > 0
                && (float) $precioCompra >= (float) $precioVentaBase
            ) {
                $validator->errors()->add(
                    'precio_compra',
                    'El precio de compra no puede ser mayor o igual al precio de venta base.'
                );
            }

            // Regla de negocio: Validar que las fuentes de imágenes no correspondan a assets de prueba
            $camposFoto = ['foto_frente', 'foto_atras', 'foto_costado', 'foto_detalle'];
            foreach ($camposFoto as $campo) {
                $val = $this->input($campo);
                if (is_string($val) && \App\Helpers\ImageValidationHelper::isTestOrInvalidAsset($val)) {
                    $validator->errors()->add(
                        $campo,
                        "La foto proporcionada en '{$campo}' no puede ser una imagen de prueba o placeholder genérico."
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
            'id_categoria'         => 'categoría',
            'nombre_p'             => 'nombre del producto',
            'descripcion'          => 'descripción',
            'id_marca'             => 'marca del producto',
            'tipo_manejo'          => 'tipo de manejo',
            'permite_alquiler'     => 'permite alquiler',
            'precio_compra'        => 'precio de compra',
            'precio_venta_base'    => 'precio de venta base',
            'precio_alquiler_base' => 'precio de alquiler base',
            'stock_minimo'         => 'stock mínimo',
            'activo'               => 'estado activo',
            'foto_frente'          => 'foto de frente',
            'foto_atras'           => 'foto de atrás',
            'foto_costado'         => 'foto de costado',
            'foto_detalle'         => 'foto de detalle',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre_p.unique'          => 'Ya existe un producto con este nombre.',
            'id_categoria.exists'      => 'La categoría seleccionada no existe.',
            'precio_venta_base.min'    => 'El :attribute debe ser mayor a cero.',
            'precio_alquiler_base.min' => 'El :attribute debe ser mayor a cero.',
        ];
    }
}
