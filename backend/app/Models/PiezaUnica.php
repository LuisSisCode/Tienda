<?php

namespace App\Models;

use App\Enums\EstadoPieza;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PiezaUnica extends Model
{
    use Auditable;
    use HasCustomTimestamps;
    use HasFactory;

    protected $table = 'piezas_unicas';

    protected $primaryKey = 'id_pieza';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';

    const UPDATED_AT = null;

    protected $fillable = [
        'id_producto',
        'codigo_barra',
        'id_talla',
        'id_color',
        'estado',
        'precio_compra',
        'precio_venta',
        'precio_alquiler',
        'fecha_ingreso',
        'notas',
    ];

    protected $casts = [
        'id_talla' => 'integer',
        'id_color' => 'integer',
        'estado' => EstadoPieza::class,
        'precio_compra' => 'decimal:2',
        'precio_venta' => 'decimal:2',
        'precio_alquiler' => 'decimal:2',
        'fecha_ingreso' => 'datetime',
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
        return $this->hasMany(DetalleVenta::class, 'id_pieza', 'id_pieza');
    }

    /**
     * Relation with Detalles Alquiler.
     */
    public function detallesAlquiler()
    {
        return $this->hasMany(DetalleAlquiler::class, 'id_pieza', 'id_pieza');
    }

    /**
     * Relation with Detalles Compra.
     */
    public function detallesCompra()
    {
        return $this->hasMany(DetalleCompra::class, 'id_pieza', 'id_pieza');
    }

    /**
     * Relation with Fotos.
     */
    public function fotos()
    {
        return $this->hasMany(FotoProducto::class, 'id_pieza', 'id_pieza');
    }
}
