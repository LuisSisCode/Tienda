<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class DetalleDevolucion extends Model
{
    use Auditable;

    protected $table = 'detalle_devoluciones';
    protected $primaryKey = 'id_detalle_devolucion';

    public $timestamps = false;

    protected $fillable = [
        'id_devolucion',
        'id_detalle_v',
        'cantidad',
        'monto_devuelto',
    ];

    protected $casts = [
        'monto_devuelto' => 'decimal:2',
    ];

    /**
     * Relation with Devolucion.
     */
    public function devolucion()
    {
        return $this->belongsTo(Devolucion::class, 'id_devolucion', 'id_devolucion');
    }

    /**
     * Relation with DetalleVenta.
     */
    public function detalleVenta()
    {
        return $this->belongsTo(DetalleVenta::class, 'id_detalle_v', 'id_detalle_v');
    }
}
