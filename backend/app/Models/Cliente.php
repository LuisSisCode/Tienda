<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Cliente extends Model
{
    use HasFactory;
    use HasCustomTimestamps;
    use Auditable;

    protected $table = 'clientes';
    protected $primaryKey = 'id_cliente';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = null;

    protected $fillable = [
        'nombre',
        'telefono',
        'cedula_i',
        'direccion',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
    ];

    /**
     * Relation with Alquileres.
     */
    public function alquileres()
    {
        return $this->hasMany(Alquiler::class, 'id_cliente', 'id_cliente');
    }
}
