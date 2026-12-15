<?php

namespace App\Http\Requests\Reporte;

use Illuminate\Foundation\Http\FormRequest;

class IndexReporteRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // check_permission:Reportes,puede_ver ya protege la ruta.
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            // ── Filtro de período rápido ──────────────────────────────────────────
            'periodo'        => ['sometimes', 'nullable', 'string',
                                 'in:hoy,esta_semana,este_mes,este_anio,todo,personalizado'],

            // ── Parámetros de Exportación y Comparación ───────────────────────────
            'formato'        => ['sometimes', 'nullable', 'string', 'in:json,pdf,excel,csv,xlsx'],
            'comparar_con'   => ['sometimes', 'nullable', 'string', 'in:year,month,custom'],

            // ── Rango personalizado (solo cuando periodo=personalizado) ───────────
            'fecha_desde'    => ['sometimes', 'nullable', 'date'],
            'fecha_hasta'    => ['sometimes', 'nullable', 'date', 'after_or_equal:fecha_desde'],
            'fecha_inicio'   => ['sometimes', 'nullable', 'date'],
            'fecha_fin'      => ['sometimes', 'nullable', 'date'],
            'granularidad'   => ['sometimes', 'nullable', 'string', 'in:hora,dia,semana,mes'],


            // ── Filtros dimensionales ─────────────────────────────────────────────
            'id_inventario'  => ['sometimes', 'nullable', 'integer', 'exists:inventarios,id_inventario'],
            'id_categoria'   => ['sometimes', 'nullable', 'integer', 'exists:categoria_inventarios,id_categoria'],
            'id_marca'       => ['sometimes', 'nullable', 'integer', 'exists:marca_p,id_marca'],
            'id_producto'    => ['sometimes', 'nullable', 'integer', 'exists:productos,id_producto'],
            'id_cliente'     => ['sometimes', 'nullable', 'integer', 'exists:clientes,id_cliente'],
            'id_usuario'     => ['sometimes', 'nullable', 'integer', 'exists:usuarios,id_usuario'],
            'id_metodo_pago' => ['sometimes', 'nullable', 'integer', 'exists:metodo_pago,id_metodo_p'],
            'tipo'           => ['sometimes', 'nullable', 'string', 'in:todos,ingreso,egreso'],
            'clasificacion'  => ['sometimes', 'nullable', 'string', 'max:50'],
            'tipo_manejo'    => ['sometimes', 'nullable', 'string', 'in:todos,stock,pieza_unica'],
            'estado_stock'   => ['sometimes', 'nullable', 'string', 'in:todos,normal,bajo,agotado'],


            // ── Búsqueda, paginación y ordenamiento ────────────────────────────────
            'buscar'         => ['sometimes', 'nullable', 'string', 'max:100'],
            'page'           => ['sometimes', 'nullable', 'integer', 'min:1'],
            'per_page'       => ['sometimes', 'nullable', 'integer', 'min:1', 'max:10000'],
            'sort_by'        => ['sometimes', 'nullable', 'string', 'in:fecha,fecha_hora,fecha_alquiler,total,total_alquiler,numero_boleta,id_venta,id_alquiler,nombre,tipo_manejo,stock_actual,precio_venta,unidades_vendidas,ingresos,utilidad,margen_pct,creado_en,id_producto,monto,id_financiero,categoria,tipo,descripcion'],
            'sort_dir'       => ['sometimes', 'nullable', 'string', 'in:asc,desc,ASC,DESC'],
        ];
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'periodo'        => 'período',
            'fecha_desde'    => 'fecha de inicio',
            'fecha_hasta'    => 'fecha de fin',
            'id_inventario'  => 'inventario/sección',
            'id_categoria'   => 'categoría',
            'id_producto'    => 'producto',
            'id_cliente'     => 'cliente',
            'id_usuario'     => 'usuario/vendedor',
            'id_metodo_pago' => 'método de pago',
            'buscar'         => 'búsqueda',
            'page'           => 'página',
            'per_page'       => 'registros por página',
        ];
    }
}
