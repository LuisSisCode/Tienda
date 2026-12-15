<?php

namespace App\Models\Views;

use App\Enums\ClasificacionGasto;
use App\Enums\TipoMovimientoFin;
use Illuminate\Database\Eloquent\Model;

class LibroCaja extends Model
{
    protected $table = 'vw_libro_caja';
    protected $primaryKey = 'id_financiero';

    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [];

    protected $casts = [
        'fecha' => 'datetime',
        'tipo' => TipoMovimientoFin::class,
        'clasificacion' => ClasificacionGasto::class,
        'monto' => 'decimal:2',
    ];

    /**
     * Disable writing to views.
     */
    public function save(array $options = [])
    {
        return false;
    }

    public function delete()
    {
        return false;
    }

    public function update(array $attributes = [], array $options = [])
    {
        return false;
    }
}
