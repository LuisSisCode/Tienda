<?php

namespace App\Models;

use App\Enums\EstadoAlquiler;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Model;

class Alquiler extends Model
{
    use HasCustomTimestamps;
    use Auditable;

    protected $table = 'alquileres';
    protected $primaryKey = 'id_alquiler';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'id_cliente',
        'id_usuario',
        'id_garantia',
        'id_metodo_p',
        'id_caja',
        'fecha_alquiler',
        'fecha_devolucion_estimada',
        'fecha_devolucion_real',
        'multa_retraso',
        'multa_danio',
        'monto_recibido',
        'cambio',
        'estado',
        'total_alquiler',
    ];

    protected $casts = [
        'fecha_alquiler' => 'datetime',
        'fecha_devolucion_estimada' => 'datetime',
        'fecha_devolucion_real' => 'datetime',
        'multa_retraso' => 'decimal:2',
        'multa_danio' => 'decimal:2',
        'monto_recibido' => 'decimal:2',
        'cambio' => 'decimal:2',
        'estado' => EstadoAlquiler::class,
        'total_alquiler' => 'decimal:2',
        'creado_en' => 'datetime',
        'id_caja' => 'integer',
    ];

    /**
     * Relation with Cliente.
     */
    public function cliente()
    {
        return $this->belongsTo(Cliente::class, 'id_cliente', 'id_cliente');
    }

    /**
     * Relation with Usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Relation with Garantia.
     */
    public function garantia()
    {
        return $this->belongsTo(GarantiaAlquiler::class, 'id_garantia', 'id_garantia');
    }

    /**
     * Relation with MetodoPago.
     */
    public function metodoPago()
    {
        return $this->belongsTo(MetodoPago::class, 'id_metodo_p', 'id_metodo_p');
    }

    /**
     * Relation with Detalles.
     */
    public function detalles()
    {
        return $this->hasMany(DetalleAlquiler::class, 'id_alquiler', 'id_alquiler');
    }

    /**
     * Relation with Movimientos Financieros.
     */
    public function movimientosFinancieros()
    {
        return $this->hasMany(MovimientoFinanciero::class, 'id_alquiler', 'id_alquiler');
    }

    /**
     * Relation with Caja.
     */
    public function caja()
    {
        return $this->belongsTo(Caja::class, 'id_caja', 'id_caja');
    }

    /**
     * Desglose de pagos (soporte para pago mixto).
     */
    public function pagos()
    {
        return $this->hasMany(AlquilerPago::class, 'id_alquiler', 'id_alquiler');
    }
}
