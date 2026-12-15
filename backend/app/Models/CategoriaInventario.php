<?php

namespace App\Models;

use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CategoriaInventario extends Model
{
    use HasFactory;
    use HasCustomTimestamps;

    protected $table = 'categoria_inventarios';
    protected $primaryKey = 'id_categoria';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = 'actualizado_en';

    protected $fillable = [
        'id_inventario',
        'nombre',
        'descripcion',
        'creado_por',
        'actualizado_por',
        'activo',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
        'actualizado_en' => 'datetime',
        'activo' => 'boolean',
    ];

    protected $attributes = [
        'activo' => true,
    ];

    /**
     * Scope: solo categorías activas.
     */
    public function scopeActivas($query)
    {
        return $query->where($this->getTable() . '.activo', true);
    }

    /**
     * Relation with Inventario.
     */
    public function inventario()
    {
        return $this->belongsTo(Inventario::class, 'id_inventario', 'id_inventario');
    }

    /**
     * Relation with Creador.
     */
    public function creador()
    {
        return $this->belongsTo(Usuario::class, 'creado_por', 'id_usuario');
    }

    /**
     * Relation with Actualizador.
     */
    public function actualizador()
    {
        return $this->belongsTo(Usuario::class, 'actualizado_por', 'id_usuario');
    }

    /**
     * Relation with Productos.
     */
    public function productos()
    {
        return $this->hasMany(Producto::class, 'id_categoria', 'id_categoria');
    }
}
