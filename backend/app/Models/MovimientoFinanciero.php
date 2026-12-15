<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class MovimientoFinanciero extends Model
{
    use Auditable;

    public function setNumeroComprobanteAttribute($value)
    {
        $this->attributes['numero_comprobante'] = (is_string($value) && trim($value) === '') ? null : $value;
    }

    protected $table = 'movimiento_financiero';
    protected $primaryKey = 'id_financiero';

    public $timestamps = false;

    protected $fillable = [
        'id_movimiento',
        'id_usuario',
        'id_venta',
        'id_alquiler',
        'id_compra',
        'id_caja',
        'monto',
        'descripcion',
        'subtipo',            // ALTO-NEW-1: campo de sub-tipo estructurado (garantia_recibida, retiro_manual, etc.)
        'numero_comprobante',
        'fecha',
        'anulado',
    ];

    protected $casts = [
        'monto'   => 'decimal:2',
        'fecha'   => 'datetime',
        'id_caja' => 'integer',
        'anulado' => 'boolean',
    ];

    /**
     * Scope para movimientos no anulados (activos).
     */
    public function scopeActivos($query)
    {
        return $query->where('anulado', false);
    }

    /**
     * Relation with Categoria.
     */
    public function categoria()
    {
        return $this->belongsTo(CategoriaFinanciero::class, 'id_movimiento', 'id_movimiento');
    }

    /**
     * Relation with Usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Relation with Venta.
     */
    public function venta()
    {
        return $this->belongsTo(Venta::class, 'id_venta', 'id_venta');
    }

    /**
     * Relation with Alquiler.
     */
    public function alquiler()
    {
        return $this->belongsTo(Alquiler::class, 'id_alquiler', 'id_alquiler');
    }

    /**
     * Relation with Compra.
     */
    public function compra()
    {
        return $this->belongsTo(Compra::class, 'id_compra', 'id_compra');
    }

    /**
     * Relation with Caja.
     */
    public function caja()
    {
        return $this->belongsTo(Caja::class, 'id_caja', 'id_caja');
    }
}
