<?php

namespace App\Models;

use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Inventario extends Model
{
    use HasFactory;
    use HasCustomTimestamps;

    protected $table = 'inventarios';
    protected $primaryKey = 'id_inventario';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'nombre',
        'foto',
        'descripcion',
        'activo',
    ];

    protected $casts = [
        'activo' => 'boolean',
        'creado_en' => 'datetime',
    ];

    /**
     * Relation with Categorias.
     */
    public function categorias()
    {
        return $this->hasMany(CategoriaInventario::class, 'id_inventario', 'id_inventario');
    }
}
