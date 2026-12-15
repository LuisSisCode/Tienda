<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Talla extends Model
{
    use HasFactory;

    protected $table = 'tallas';
    protected $primaryKey = 'id_talla';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'tipo_talla',
        'valor',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
    ];

    /**
     * Relación con VarianteProducto.
     */
    public function variantes()
    {
        return $this->hasMany(VarianteProducto::class, 'id_talla', 'id_talla');
    }

    /**
     * Relación con PiezaUnica.
     */
    public function piezasUnicas()
    {
        return $this->hasMany(PiezaUnica::class, 'id_talla', 'id_talla');
    }
}
