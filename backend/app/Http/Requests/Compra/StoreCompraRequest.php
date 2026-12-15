<?php

namespace App\Http\Requests\Compra;

use Illuminate\Foundation\Http\FormRequest;
use App\Models\VarianteProducto;
use Illuminate\Validation\Rule;

class StoreCompraRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('Compras', 'puede_crear')
            || $this->user()?->hasPermission('Inventario', 'puede_crear')
            || false;
    }

    public function rules(): array
    {
        return [
            // Permitir fecha y hora de la compra hasta el fin del día actual (sin permitir fechas de días futuros)
            'fecha_compra'   => ['sometimes', 'date', 'before_or_equal:today 23:59:59'],
            'metodo_pago'    => ['required', 'string', Rule::in(['Efectivo', 'Transferencia', 'Tarjeta', 'Crédito Proveedor', 'Crédito', 'Otro'])],
            'fuente_fondos'  => ['required', 'string', Rule::in(['caja', 'capital_propio', 'credito_proveedor'])],
            'notas'          => ['nullable', 'string', 'max:500'],
            'detalles'       => ['required', 'array', 'min:1'],
            'detalles.*.id_producto'            => ['required', 'integer', 'exists:productos,id_producto'],
            // HIGH-1 (2DA): validar que si se envía id_variante, exista en la base de datos
            'detalles.*.id_variante'            => ['nullable', 'integer', 'exists:variantes_producto,id_variante'],
            'detalles.*.id_talla'               => ['nullable', 'integer', 'exists:tallas,id_talla'],
            'detalles.*.id_color'               => ['nullable', 'integer', 'exists:colores,id_color'],
            'detalles.*.talla'                  => ['nullable', 'string', 'max:50'],
            'detalles.*.color'                  => ['nullable', 'string', 'max:50'],
            'detalles.*.cantidad'               => ['nullable', 'integer', 'min:1'],
            'detalles.*.precio_compra_unitario' => ['nullable', 'numeric', 'min:0.01'],
            'detalles.*.precio_venta'           => ['nullable', 'numeric', 'min:0.01'],
            'detalles.*.piezas'                 => ['nullable', 'array'],
            'detalles.*.piezas.*.codigo_barra'  => ['nullable', 'string', 'max:50'],
            'detalles.*.piezas.*.precio_compra_unitario' => ['nullable', 'numeric', 'min:0.01'],
            'detalles.*.piezas.*.id_talla'      => ['nullable', 'integer', 'exists:tallas,id_talla'],
            'detalles.*.piezas.*.id_color'      => ['nullable', 'integer', 'exists:colores,id_color'],
            'detalles.*.piezas.*.talla'         => ['nullable', 'string', 'max:50'],
            'detalles.*.piezas.*.color'         => ['nullable', 'string', 'max:50'],
        ];
    }

    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $detalles = $this->input('detalles', []);
            $variantesVistas = [];
            $codigosBarraVistos = [];

            // Precargar productos y variantes en bloque para evitar N+1
            $idsProductos = array_filter(array_unique(array_column($detalles, 'id_producto')));
            $productosCache = \DB::table('productos')
                ->whereIn('id_producto', $idsProductos)
                ->get()
                ->keyBy('id_producto');

            $idsVariantes = array_filter(array_unique(array_column($detalles, 'id_variante')));
            $variantesCache = !empty($idsVariantes)
                ? VarianteProducto::whereIn('id_variante', $idsVariantes)->get()->keyBy('id_variante')
                : collect();

            foreach ($detalles as $index => $item) {
                $idProducto = $item['id_producto'] ?? null;
                if (!$idProducto) continue;

                $producto = $productosCache[$idProducto] ?? null;
                if (!$producto) continue;

                if ($producto->tipo_manejo === 'stock') {
                    if (isset($item['piezas'])) {
                        $validator->errors()->add("detalles.{$index}.piezas", "El producto de tipo 'stock' no debe contener piezas.");
                    }

                    $idVariante = $item['id_variante'] ?? null;
                    if (empty($idVariante)) {
                        $idTalla = $item['id_talla'] ?? null;
                        $idColor = $item['id_color'] ?? null;
                        $tallaStr = $item['talla'] ?? null;
                        $colorStr = $item['color'] ?? null;
                        if (empty($idTalla) && empty($idColor) && empty($tallaStr) && empty($colorStr)) {
                            $validator->errors()->add("detalles.{$index}.id_variante", "Debe especificar una variante existente o al menos una talla/color para crear la variante.");
                        }
                    } else {
                        $variante = $variantesCache->get($idVariante);
                        if (!$variante) {
                            $validator->errors()->add("detalles.{$index}.id_variante", "La variante seleccionada no existe en el catálogo.");
                        } elseif ((int)$variante->id_producto !== (int)$idProducto) {
                            $validator->errors()->add("detalles.{$index}.id_variante", "La variante seleccionada no pertenece al producto especificado.");
                        }

                        if (in_array($idVariante, $variantesVistas)) {
                            $validator->errors()->add("detalles.{$index}.id_variante", "La variante seleccionada ya está incluida en otra línea.");
                        } else {
                            $variantesVistas[] = $idVariante;
                        }
                    }

                    $cantidad = $item['cantidad'] ?? null;
                    if (empty($cantidad) || (int)$cantidad <= 0) {
                        $validator->errors()->add("detalles.{$index}.cantidad", "La cantidad debe ser mayor a cero.");
                    }

                    $precio = $item['precio_compra_unitario'] ?? null;
                    if (is_null($precio) || (float)$precio <= 0) {
                        $validator->errors()->add("detalles.{$index}.precio_compra_unitario", "El precio de compra unitario debe ser mayor a cero.");
                    }

                } else { // pieza_unica
                    if (isset($item['id_variante']) && !empty($item['id_variante'])) {
                        $validator->errors()->add("detalles.{$index}.id_variante", "Los productos de tipo 'pieza_unica' no deben tener variante.");
                    }
                    if (isset($item['cantidad']) && (int)$item['cantidad'] > 1) {
                        $validator->errors()->add("detalles.{$index}.cantidad", "Los productos de tipo 'pieza_unica' no deben tener cantidad superior a 1 por línea.");
                    }

                    $piezas = $item['piezas'] ?? null;
                    if (empty($piezas) || !is_array($piezas) || count($piezas) < 1) {
                        $validator->errors()->add("detalles.{$index}.piezas", "Debe incluir al menos una pieza para productos de tipo 'pieza_unica'.");
                    } else {
                        foreach ($piezas as $pIdx => $pieza) {
                            $codigo = !empty($pieza['codigo_barra']) ? trim($pieza['codigo_barra']) : null;
                            
                            // CRIT-2 (2DA): si el código es nulo, ComprasService lo autogenera.
                            // Solo si se provee un código explícito, validamos unicidad global y en el payload.
                            if (!empty($codigo)) {
                                $existe = \App\Services\BarcodeService::existeCodigoBarrasGlobal($codigo);
                                if ($existe) {
                                    $validator->errors()->add("detalles.{$index}.piezas.{$pIdx}.codigo_barra", "El código de barra {$codigo} ya existe en el sistema.");
                                }

                                if (in_array($codigo, $codigosBarraVistos)) {
                                    $validator->errors()->add("detalles.{$index}.piezas.{$pIdx}.codigo_barra", "El código de barra {$codigo} está duplicado en la petición.");
                                } else {
                                    $codigosBarraVistos[] = $codigo;
                                }
                            }

                            $precio = $pieza['precio_compra_unitario'] ?? null;
                            if (is_null($precio) || (float)$precio <= 0) {
                                $validator->errors()->add("detalles.{$index}.piezas.{$pIdx}.precio_compra_unitario", "El precio de compra unitario de la pieza debe ser mayor a cero.");
                            }
                            // HIGH-2 (2DA): id_talla e id_color ya son validados por exists: en rules()
                        }
                    }
                }
            }
        });
    }

    public function attributes(): array
    {
        return [
            'fecha_compra'                      => 'fecha de compra',
            'metodo_pago'                       => 'método de pago',
            'notas'                             => 'notas',
            'detalles'                          => 'detalles de la compra',
            'detalles.*.id_producto'            => 'producto',
        ];
    }

    public function messages(): array
    {
        return [
            'detalles.required' => 'Debe incluir al menos un detalle en la compra.',
            'metodo_pago.in'    => 'El método de pago seleccionado no es válido.',
        ];
    }
}
