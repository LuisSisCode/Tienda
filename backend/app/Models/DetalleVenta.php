<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class DetalleVenta extends Model
{
    use Auditable;
    protected $table = 'detalle_venta';
    protected $primaryKey = 'id_detalle_v';

    public $timestamps = false;

    protected $fillable = [
        'id_venta',
        'id_variante',
        'id_pieza',
        'cantidad',
        'precio_unitario',
        'subtotal',
        'anulado',
        'fecha_anulacion',
        'id_usuario_anulacion',
        'motivo_anulacion',
        'costo_unitario',
    ];

    protected $casts = [
        'precio_unitario' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'anulado' => 'boolean',
        'fecha_anulacion' => 'datetime',
        'costo_unitario' => 'decimal:2',
    ];

    /**
     * Relation with Venta.
     */
    public function venta()
    {
        return $this->belongsTo(Venta::class, 'id_venta', 'id_venta');
    }

    /**
     * Relation with Variante.
     */
    public function variante()
    {
        return $this->belongsTo(VarianteProducto::class, 'id_variante', 'id_variante');
    }

    /**
     * Relation with Pieza.
     */
    public function pieza()
    {
        return $this->belongsTo(PiezaUnica::class, 'id_pieza', 'id_pieza');
    }

    /**
     * Relation with Usuario Anulacion.
     */
    public function usuarioAnulacion()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_anulacion', 'id_usuario');
    }

    /**
     * Relation with Devoluciones (detalle).
     */
    public function devoluciones()
    {
        return $this->hasMany(DetalleDevolucion::class, 'id_detalle_v', 'id_detalle_v');
    }
}
