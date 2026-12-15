<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VentaPago extends Model
{
    protected $table = 'venta_pagos';
    protected $primaryKey = 'id_venta_pago';

    public $timestamps = false;

    protected $fillable = [
        'id_venta',
        'id_metodo_pago',
        'monto',
        'creado_en',
    ];

    protected $casts = [
        'monto'     => 'decimal:2',
        'creado_en' => 'datetime',
    ];

    public function venta()
    {
        return $this->belongsTo(Venta::class, 'id_venta', 'id_venta');
    }

    public function metodoPago()
    {
        return $this->belongsTo(MetodoPago::class, 'id_metodo_pago', 'id_metodo_p');
    }
}
