<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AlquilerPago extends Model
{
    protected $table = 'alquiler_pagos';
    protected $primaryKey = 'id_alquiler_pago';

    public $timestamps = false;

    protected $fillable = [
        'id_alquiler',
        'id_metodo_p',
        'monto',
        'creado_en',
    ];

    protected $casts = [
        'monto'     => 'decimal:2',
        'creado_en' => 'datetime',
    ];

    public function alquiler()
    {
        return $this->belongsTo(Alquiler::class, 'id_alquiler', 'id_alquiler');
    }

    public function metodoPago()
    {
        return $this->belongsTo(MetodoPago::class, 'id_metodo_p', 'id_metodo_p');
    }
}
