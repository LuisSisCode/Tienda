<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Model;

class Compra extends Model
{
    use HasCustomTimestamps;
    use Auditable;

    protected $table = 'compras';
    protected $primaryKey = 'id_compra';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'id_usuario',
        'fecha_compra',
        'monto_total',
        'metodo_pago',
        'fuente_fondos',
        'notas',
        'estado',
        'fecha_anulacion',
        'id_usuario_anulacion',
        'motivo_anulacion',
    ];

    protected $casts = [
        'fecha_compra'    => 'datetime',
        'monto_total'     => 'decimal:2',
        'creado_en'       => 'datetime',
        'fecha_anulacion' => 'datetime',
    ];

    /**
     * Scope para compras activas / completadas.
     */
    public function scopeCompletadas($query)
    {
        return $query->where('estado', 'completada');
    }

    /**
     * Scope para compras anuladas.
     */
    public function scopeAnuladas($query)
    {
        return $query->where('estado', 'anulada');
    }

    /**
     * Relation with Usuario que registró.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Relation with Usuario que anuló.
     */
    public function usuarioAnulacion()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_anulacion', 'id_usuario');
    }

    /**
     * Relation with Detalles.
     */
    public function detalles()
    {
        return $this->hasMany(DetalleCompra::class, 'id_compra', 'id_compra');
    }

    /**
     * Relation with Movimiento Financiero.
     */
    public function movimientosFinancieros()
    {
        return $this->hasMany(MovimientoFinanciero::class, 'id_compra', 'id_compra');
    }
}
