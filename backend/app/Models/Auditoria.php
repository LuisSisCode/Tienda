<?php

namespace App\Models;

use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Model;

class Auditoria extends Model
{
    use HasCustomTimestamps;

    protected $table = 'auditoria';
    protected $primaryKey = 'id_auditoria';

    public $timestamps = false;

    const CREATED_AT = 'fecha';
    const UPDATED_AT = null;

    protected $fillable = [
        'id_usuario',
        'tabla_afectada',
        'id_registro',
        'accion',
        'datos_antes',
        'datos_despues',
    ];

    protected $casts = [
        'datos_antes' => 'array',
        'datos_despues' => 'array',
        'fecha' => 'datetime',
    ];

    /**
     * Relation with Usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }
}
