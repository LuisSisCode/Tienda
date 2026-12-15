<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MetodoPago extends Model
{
    protected $table = 'metodo_pago';
    protected $primaryKey = 'id_metodo_p';

    public $timestamps = false;

    protected $fillable = [
        'nombre',
    ];

    /**
     * Relation with Ventas.
     */
    public function ventas()
    {
        return $this->hasMany(Venta::class, 'id_metodo_pago', 'id_metodo_p');
    }

    /**
     * Relation with Alquileres.
     */
    public function alquileres()
    {
        return $this->hasMany(Alquiler::class, 'id_metodo_p', 'id_metodo_p');
    }
}
