<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HistorialPassword extends Model
{
    protected $table = 'historial_passwords';
    protected $primaryKey = 'id_historial';

    public $timestamps = false;

    protected $fillable = [
        'id_usuario',
        'password_hash',
        'creado_en',
    ];

    protected $casts = [
        'creado_en' => 'datetime',
    ];

    /**
     * Relación con el usuario.
     */
    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }
}
