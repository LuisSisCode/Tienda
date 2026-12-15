<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class Devolucion extends Model
{
    use Auditable;

    protected $table = 'devoluciones';
    protected $primaryKey = 'id_devolucion';

    public $timestamps = false;

    protected $fillable = [
        'id_venta',
        'id_usuario',
        'id_caja',
        'monto_reembolso',
        'motivo',
        'fecha_devolucion',
        'creado_en',
    ];

    protected $casts = [
        'monto_reembolso' => 'decimal:2',
        'fecha_devolucion' => 'datetime',
        'creado_en' => 'datetime',
    ];

    /**
     * Relation with Venta.
     */
    public function venta()
    {
        return $this->belongsTo(Venta::class, 'id_venta', 'id_venta');
    }

    /**
     * Relation with Usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Relation with Caja.
     */
    public function caja()
    {
        return $this->belongsTo(Caja::class, 'id_caja', 'id_caja');
    }

    /**
     * Relation with Detalles.
     */
    public function detalles()
    {
        return $this->hasMany(DetalleDevolucion::class, 'id_devolucion', 'id_devolucion');
    }
}
