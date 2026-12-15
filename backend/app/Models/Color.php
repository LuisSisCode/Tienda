<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Color extends Model
{
    use HasFactory;

    protected $table = 'colores';
    protected $primaryKey = 'id_color';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'nombre',
        'codigo_hex',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
    ];

    /**
     * Relación con VarianteProducto.
     */
    public function variantes()
    {
        return $this->hasMany(VarianteProducto::class, 'id_color', 'id_color');
    }

    /**
     * Relación con PiezaUnica.
     */
    public function piezasUnicas()
    {
        return $this->hasMany(PiezaUnica::class, 'id_color', 'id_color');
    }
}
