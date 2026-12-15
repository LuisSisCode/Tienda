<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

class Rol extends Model
{
    use Auditable;
    protected $table = 'roles';
    protected $primaryKey = 'id_rol';

    public $timestamps = false;

    protected $fillable = [
        'nombre',
        'descripcion',
    ];

    /**
     * Relation with Usuarios.
     */
    public function usuarios()
    {
        return $this->belongsToMany(Usuario::class, 'usuario_rol', 'id_rol', 'id_usuario');
    }

    /**
     * Relation with Permisos.
     */
    public function permisos()
    {
        return $this->hasMany(PermisoRolModulo::class, 'id_rol', 'id_rol');
    }
}
