<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Builder;

class DispositivoConfiable extends Model
{
    const CREATED_AT = 'creado_en';
    const UPDATED_AT = 'actualizado_en';

    protected $table = 'dispositivos_confiables';
    protected $primaryKey = 'id_dispositivo';

    protected $fillable = [
        'id_usuario',
        'device_token_hash',
        'user_agent',
        'ip_registro',
        'last_used_at',
        'revoked_at',
    ];

    protected $casts = [
        'last_used_at' => 'datetime',
        'revoked_at'   => 'datetime',
        'creado_en'    => 'datetime',
        'actualizado_en' => 'datetime',
    ];

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(Usuario::class, 'id_usuario', 'id_usuario');
    }

    /**
     * Scope para dispositivos activos (no revocados y usados en los últimos 90 días).
     */
    public function scopeActivo(Builder $query): Builder
    {
        return $query->whereNull('revoked_at')
            ->where('last_used_at', '>=', now()->subDays(90));
    }

    /**
     * Determina si el dispositivo sigue siendo válido.
     */
    public function esValido(): bool
    {
        if ($this->revoked_at !== null) {
            return false;
        }

        if ($this->last_used_at < now()->subDays(90)) {
            return false;
        }

        return true;
    }
}
