<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Notificacion extends Model
{
    use HasFactory;

    protected $table = 'notificaciones';

    protected $fillable = [
        'tipo',
        'categoria',
        'titulo',
        'mensaje',
        'leida',
        'descartada',
        'link',
        'meta',
        'usuario_id',
        'fecha_leida',
    ];

    protected $casts = [
        'leida' => 'boolean',
        'descartada' => 'boolean',
        'meta' => 'array',
        'fecha_leida' => 'datetime',
    ];

    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'usuario_id', 'id_usuario');
    }
}
