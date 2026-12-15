<?php

namespace App\Models;

use App\Enums\TipoFoto;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Model;

class FotoProducto extends Model
{
    use HasCustomTimestamps;

    protected $table = 'fotos_producto';
    protected $primaryKey = 'id_foto';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'id_producto',
        'id_variante',
        'id_pieza',
        'url',
        'tipo_foto',
        'es_principal',
        'orden',
    ];

    protected $casts = [
        'tipo_foto' => TipoFoto::class,
        'es_principal' => 'boolean',
        'creado_en' => 'datetime',
    ];

    /**
     * Relation with Producto.
     */
    public function producto()
    {
        return $this->belongsTo(Producto::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Variante.
     */
    public function variante()
    {
        return $this->belongsTo(VarianteProducto::class, 'id_variante', 'id_variante');
    }

    /**
     * Relation with Pieza.
     */
    public function pieza()
    {
        return $this->belongsTo(PiezaUnica::class, 'id_pieza', 'id_pieza');
    }
}
