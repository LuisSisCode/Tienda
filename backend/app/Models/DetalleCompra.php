<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class DetalleCompra extends Model
{
    use Auditable;
    protected $table = 'detalle_compras';
    protected $primaryKey = 'id_detalle_compra';

    public $timestamps = false;

    protected $fillable = [
        'id_compra',
        'id_producto',
        'id_variante',
        'id_pieza',
        'cantidad',
        'precio_compra_unitario',
        'subtotal',
        'anulado',
    ];

    protected $casts = [
        'precio_compra_unitario' => 'decimal:2',
        'subtotal'               => 'decimal:2',
        'anulado'                => 'boolean',
    ];

    /**
     * Relation with Compra.
     */
    public function compra()
    {
        return $this->belongsTo(Compra::class, 'id_compra', 'id_compra');
    }

    /**
     * Relation with Producto.
     */
    public function producto()
    {
        return $this->belongsTo(Producto::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Variante.
     */
    public function variante()
    {
        return $this->belongsTo(VarianteProducto::class, 'id_variante', 'id_variante');
    }

    /**
     * Relation with PiezaUnica.
     */
    public function piezaUnica()
    {
        return $this->belongsTo(PiezaUnica::class, 'id_pieza', 'id_pieza');
    }
}
