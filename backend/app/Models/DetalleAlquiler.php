<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class DetalleAlquiler extends Model
{
    use Auditable;
    protected $table = 'detalle_alquileres';
    protected $primaryKey = 'id_detalle_a';

    public $timestamps = false;

    protected $fillable = [
        'id_alquiler',
        'id_pieza',
        'precio_alquiler',
        'condicion_entrega',
        'condicion_devolucion',
    ];

    protected $casts = [
        'precio_alquiler' => 'decimal:2',
    ];

    /**
     * Relation with Alquiler.
     */
    public function alquiler()
    {
        return $this->belongsTo(Alquiler::class, 'id_alquiler', 'id_alquiler');
    }

    /**
     * Relation with Pieza.
     */
    public function pieza()
    {
        return $this->belongsTo(PiezaUnica::class, 'id_pieza', 'id_pieza');
    }
}
