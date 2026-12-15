<?php

namespace App\Http\Requests\Producto;

use App\Enums\TipoManejoProducto;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class UpdateProductoRequest extends FormRequest
{
    /**
     * Valida permisos granulares en el payload por presencia estricta de la clave en la petición.
     * Si el request incluye cualquiera de las claves avanzadas ('codigo_barras', 'id_categoria',
     * 'tipo_manejo', 'foto_frente', 'foto_atras', 'foto_costado', 'foto_detalle'),
     * se RECHAZA con 403 si el usuario carece del permiso productos.editar.avanzado,
     * INDEPENDIENTEMENTE de si el valor enviado coincide con el valor actualmente guardado.
     */
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user) {
            return false;
        }

        $payloadKeys = array_unique(array_merge(
            array_keys($this->all()),
            array_keys($this->query->all()),
            $this->files->keys()
        ));

        // Regla de Confidencialidad Financiera:
        // Solo administradores pueden modificar o asignar precio_compra en un producto ya existente.
        // Se rechaza con 403 si un Encargado o no-admin intenta enviar precio_compra.
        if (in_array('precio_compra', $payloadKeys, true) && ! $user->can('verCostos', \App\Models\Producto::class)) {
            return false;
        }

        // Si se envían variantes o piezas con precio_compra por un no-admin, rechazar con 403.
        if (! $user->can('verCostos', \App\Models\Producto::class)) {
            if ($this->has('variantes')) {
                $variantes = is_string($this->input('variantes')) ? json_decode($this->input('variantes'), true) : $this->input('variantes');
                if (is_array($variantes)) {
                    foreach ($variantes as $v) {
                        if (is_array($v) && isset($v['precio_compra']) && $v['precio_compra'] !== null) {
                            return false;
                        }
                    }
                }
            }

            if ($this->has('piezas')) {
                $piezas = is_string($this->input('piezas')) ? json_decode($this->input('piezas'), true) : $this->input('piezas');
                if (is_array($piezas)) {
                    foreach ($piezas as $p) {
                        if (is_array($p) && isset($p['precio_compra']) && $p['precio_compra'] !== null) {
                            return false;
                        }
                    }
                }
            }
        }

        // Cambio estructural de tipo_manejo (stock vs pieza_unica): reservado para admin
        if (in_array('tipo_manejo', $payloadKeys, true)) {
            $producto = $this->route('producto');
            $prodModel = $producto instanceof \App\Models\Producto ? $producto : \App\Models\Producto::find($producto);
            if ($prodModel && $prodModel->tipo_manejo?->value !== $this->input('tipo_manejo')) {
                if (! $user->can('updateAdvanced', [\App\Models\Producto::class, $producto])) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * Preparar los datos antes de la validación.
     * Decodifica variantes si se envió como string JSON dentro de FormData.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('variantes') && is_string($this->input('variantes'))) {
            $decoded = json_decode($this->input('variantes'), true);
            if (is_array($decoded)) {
                $this->merge(['variantes' => $decoded]);
            }
        }
    }

    /**
     * Get the validation rules that apply to the request.
     * Usamos 'sometimes' para permitir actualizaciones parciales.
     */
    public function rules(): array
    {
        return [
            'id_categoria' => [
                'sometimes',
                'integer',
                'exists:categoria_inventarios,id_categoria',
            ],
            'nombre_p' => [
                'sometimes',
                'string',
                'min:2',
                'max:150',
                Rule::unique('productos', 'nombre_p')->ignore($this->route('producto'), 'id_producto'),
            ],
            'descripcion' => [
                'sometimes',
                'nullable',
                'string',
                'max:1000',
            ],
            'tipo_manejo' => [
                'sometimes',
                'string',
                new Enum(TipoManejoProducto::class),
            ],
            'permite_alquiler' => [
                'sometimes',
                'boolean',
            ],
            'precio_compra' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:99999.99',
            ],
            'precio_venta_base' => [
                'sometimes',
                'numeric',
                'min:0.01',
                'max:99999.99',
            ],
            'precio_alquiler_base' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0.01',
                'max:9999.99',
            ],
            'stock_minimo' => [
                'exclude_if:tipo_manejo,pieza_unica',
                'sometimes',
                'nullable',
                'integer',
                'min:0',
                'max:99',
            ],
            'activo' => [
                'sometimes',
                'boolean',
            ],
            'id_marca' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:marca_p,id_marca',
            ],
            'foto_frente' => [
                'sometimes',
                'nullable',
                Rule::when($this->hasFile('foto_frente'), ['image', 'mimes:jpeg,png,jpg,webp,heic,heif', 'max:15360']),
            ],
            'foto_atras' => [
                'sometimes',
                'nullable',
                Rule::when($this->hasFile('foto_atras'), ['image', 'mimes:jpeg,png,jpg,webp,heic,heif', 'max:15360']),
            ],
            'foto_costado' => [
                'sometimes',
                'nullable',
                Rule::when($this->hasFile('foto_costado'), ['image', 'mimes:jpeg,png,jpg,webp,heic,heif', 'max:15360']),
            ],
            'foto_detalle' => [
                'sometimes',
                'nullable',
                Rule::when($this->hasFile('foto_detalle'), ['image', 'mimes:jpeg,png,jpg,webp,heic,heif', 'max:15360']),
            ],
            'eliminar_foto_atras' => [
                'sometimes',
                'boolean',
            ],
            'eliminar_foto_costado' => [
                'sometimes',
                'boolean',
            ],
            'eliminar_foto_detalle' => [
                'sometimes',
                'boolean',
            ],
            'variantes' => [
                'sometimes',
                'array',
            ],
            'variantes.*.id_variante' => [
                'sometimes',
                'nullable',
                'integer',
            ],
            'variantes.*.id_talla' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:tallas,id_talla',
            ],
            'variantes.*.id_color' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:colores,id_color',
            ],
            'variantes.*.talla' => [
                'sometimes',
                'nullable',
                'string',
                'max:50',
            ],
            'variantes.*.color' => [
                'sometimes',
                'nullable',
                'string',
                'max:50',
            ],
            'variantes.*.stock_actual' => [
                'sometimes',
                'nullable',
                'integer',
                'min:0',
            ],
            'variantes.*.precio_venta' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
            ],
            'variantes.*.activo' => [
                'sometimes',
                'nullable',
                'boolean',
            ],
        ];
    }

    /**
     * Lógica de validación adicional.
     * Regla de negocio: si permite_alquiler=true → precio_alquiler_base es obligatorio.
     * Se evalúa considerando el valor enviado o el existente en el modelo.
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            // Con Route Model Binding, la ruta ya resuelve el modelo.
            // Se usa directamente para las comparaciones de precios.
            $producto = $this->route('producto');

            if (! $producto) {
                return;
            }

            // Usar el valor enviado o el existente
            $permiteAlquiler    = $this->has('permite_alquiler')
                ? $this->boolean('permite_alquiler')
                : (bool) $producto->permite_alquiler;

            $precioAlquilerBase = $this->has('precio_alquiler_base')
                ? $this->input('precio_alquiler_base')
                : $producto->precio_alquiler_base;

            // Regla: permite_alquiler=true requiere precio_alquiler_base
            if ($permiteAlquiler && (is_null($precioAlquilerBase) || (float) $precioAlquilerBase <= 0)) {
                $validator->errors()->add(
                    'precio_alquiler_base',
                    'El precio base de alquiler es obligatorio cuando el producto permite alquiler.'
                );
            }

            // Regla de negocio: precio_compra debe ser menor que precio_venta_base
            $precioCompra = $this->has('precio_compra')
                ? $this->input('precio_compra')
                : $producto->precio_compra;

            $precioVentaBase = $this->has('precio_venta_base')
                ? $this->input('precio_venta_base')
                : $producto->precio_venta_base;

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
                if ($this->has($campo)) {
                    $val = $this->input($campo);
                    if (is_string($val) && \App\Helpers\ImageValidationHelper::isTestOrInvalidAsset($val)) {
                        $validator->errors()->add(
                            $campo,
                            "La foto proporcionada en '{$campo}' no puede ser una imagen de prueba o placeholder genérico."
                        );
                    }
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
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre_p.unique'          => 'Ya existe otro producto con este nombre.',
            'id_categoria.exists'      => 'La categoría seleccionada no existe.',
            'precio_venta_base.min'    => 'El :attribute debe ser mayor a cero.',
            'precio_alquiler_base.min' => 'El :attribute debe ser mayor a cero.',
        ];
    }
}
