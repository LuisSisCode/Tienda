<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditoriaSeguridad extends Model
{
    protected $table = 'auditoria_seguridad';
    protected $primaryKey = 'id_auditoria';

    public $timestamps = false;

    protected $fillable = [
        'evento',
        'direccion_ip',
        'user_agent',
        'sistema_operativo',
        'navegador',
        'dispositivo',
        'id_usuario_actor',
        'id_usuario_afectado',
        'metadatos_adicionales',
        'fecha_hora',
    ];

    protected $casts = [
        'fecha_hora' => 'datetime',
        'metadatos_adicionales' => 'array',
    ];

    /**
     * Relación con el usuario actor.
     */
    public function actor()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_actor', 'id_usuario');
    }

    /**
     * Relación con el usuario afectado.
     */
    public function afectado()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_afectado', 'id_usuario');
    }
}
