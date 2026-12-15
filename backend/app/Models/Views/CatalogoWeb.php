<?php

namespace App\Models\Views;

use App\Enums\TipoManejoProducto;
use Illuminate\Database\Eloquent\Model;

class CatalogoWeb extends Model
{
    protected $table = 'mv_catalogo_web';
    protected $primaryKey = 'id_producto';

    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [];

    protected $casts = [
        'tipo_manejo' => TipoManejoProducto::class,
        'precio_venta_base' => 'decimal:2',
        'permite_alquiler' => 'boolean',
        'precio_alquiler_base' => 'decimal:2',
        'disponible' => 'boolean',
        'creado_en' => 'datetime',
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
