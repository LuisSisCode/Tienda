<?php

namespace App\Models;

use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MarcaP extends Model
{
    use HasFactory;
    use HasCustomTimestamps;

    protected $table = 'marca_p';
    protected $primaryKey = 'id_marca';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'nombre',
        'descripcion',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
    ];

    /**
     * Relation with Productos.
     */
    public function productos()
    {
        return $this->hasMany(Producto::class, 'id_marca', 'id_marca');
    }
}
