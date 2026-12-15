<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class Configuracion extends Model
{
    use Auditable;
    protected $table = 'configuracion';
    protected $primaryKey = 'id_configuracion';

    public $timestamps = false;

    protected $fillable = [
        'id_usuario',
        'clave',
        'valor',
        'descripcion',
    ];

    /**
     * Relation with Usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }
}
