<?php

namespace App\Models;

use App\Enums\EstadoVenta;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Model;

class Venta extends Model
{
    use HasCustomTimestamps;
    use Auditable;

    protected $table = 'ventas';
    protected $primaryKey = 'id_venta';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'numero_boleta',
        'id_usuario',
        'id_caja',
        'id_metodo_pago',
        'cliente_nombre',
        'fecha_hora',
        'subtotal',
        'descuento',
        'total',
        'monto_recibido',
        'cambio',
        'estado',
    ];

    protected $casts = [
        'fecha_hora' => 'datetime',
        'subtotal' => 'decimal:2',
        'descuento' => 'decimal:2',
        'total' => 'decimal:2',
        'monto_recibido' => 'decimal:2',
        'cambio' => 'decimal:2',
        'estado' => EstadoVenta::class,
        'creado_en' => 'datetime',
    ];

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
     * Relation with MetodoPago.
     */
    public function metodoPago()
    {
        return $this->belongsTo(MetodoPago::class, 'id_metodo_pago', 'id_metodo_p');
    }

    /**
     * Relation with Detalles.
     */
    public function detalles()
    {
        return $this->hasMany(DetalleVenta::class, 'id_venta', 'id_venta');
    }

    /**
     * Relation with Movimientos Financieros.
     */
    public function movimientosFinancieros()
    {
        return $this->hasMany(MovimientoFinanciero::class, 'id_venta', 'id_venta');
    }

    /**
     * Relation with Devoluciones.
     */
    public function devoluciones()
    {
        return $this->hasMany(Devolucion::class, 'id_venta', 'id_venta');
    }

    /**
     * Desglose de pagos (soporte para pago mixto).
     */
    public function pagos()
    {
        return $this->hasMany(VentaPago::class, 'id_venta', 'id_venta');
    }
}
