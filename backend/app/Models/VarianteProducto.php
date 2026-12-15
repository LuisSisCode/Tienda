<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VarianteProducto extends Model
{
    use Auditable;
    use HasCustomTimestamps;
    use HasFactory;

    protected $table = 'variantes_producto';

    protected $primaryKey = 'id_variante';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';

    const UPDATED_AT = null;

    protected $fillable = [
        'id_producto',
        'id_talla',
        'id_color',
        'codigo_barra',
        'stock_actual',
        'precio_compra',
        'precio_venta',
        'activo',
    ];

    protected $casts = [
        'id_talla' => 'integer',
        'id_color' => 'integer',
        'precio_compra' => 'decimal:2',
        'precio_venta' => 'decimal:2',
        'activo' => 'boolean',
        'creado_en' => 'datetime',
    ];

    /**
     * Relación con Talla catalog.
     */
    public function tallaRelacion()
    {
        return $this->belongsTo(Talla::class, 'id_talla', 'id_talla');
    }

    /**
     * Relación con Color catalog.
     */
    public function colorRelacion()
    {
        return $this->belongsTo(Color::class, 'id_color', 'id_color');
    }

    /**
     * Relation with Producto.
     */
    public function producto()
    {
        return $this->belongsTo(Producto::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Detalles Venta.
     */
    public function detallesVenta()
    {
        return $this->hasMany(DetalleVenta::class, 'id_variante', 'id_variante');
    }

    /**
     * Relation with Detalles Compra.
     */
    public function detallesCompra()
    {
        return $this->hasMany(DetalleCompra::class, 'id_variante', 'id_variante');
    }

    /**
     * Relation with Fotos.
     */
    public function fotos()
    {
        return $this->hasMany(FotoProducto::class, 'id_variante', 'id_variante');
    }
}
