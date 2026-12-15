<?php

namespace App\Models\Concerns;

use App\Models\Auditoria;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

trait Auditable
{
    /**
     * Define si la auditoría automática está deshabilitada temporalmente para este modelo.
     */
    public static bool $auditDisabled = false;

    /**
     * Boot trait para escuchar los eventos Eloquent.
     */
    public static function bootAuditable(): void
    {
        static::created(function ($model) {
            if (static::$auditDisabled) {
                return;
            }
            $model->recordAudit('CREAR', null, $model->filterAuditAttributes($model->getAttributes()));
        });

        static::updated(function ($model) {
            if (static::$auditDisabled) {
                return;
            }

            $dirtyKeys = array_keys($model->getDirty());
            $relevantDirty = array_diff($dirtyKeys, $model->getIgnoredAuditFields());

            if (empty($relevantDirty)) {
                return;
            }

            $original = [];
            $changes = [];

            foreach ($relevantDirty as $key) {
                $original[$key] = $model->getRawOriginal($key);
                $changes[$key] = $model->getAttribute($key);
            }

            $model->recordAudit(
                'ACTUALIZAR',
                $model->filterAuditAttributes($original),
                $model->filterAuditAttributes($changes)
            );
        });

        static::deleted(function ($model) {
            if (static::$auditDisabled) {
                return;
            }
            $model->recordAudit('ELIMINAR', $model->filterAuditAttributes($model->getAttributes()), null);
        });
    }

    /**
     * Graba el registro de auditoría en la BD.
     */
    protected function recordAudit(string $accion, ?array $datosAntes, ?array $datosDespues): void
    {
        try {
            $idUsuario = Auth::id();

            Auditoria::create([
                'id_usuario'     => $idUsuario,
                'tabla_afectada' => $this->getTable(),
                'id_registro'    => $this->getKey(),
                'accion'         => $accion,
                'datos_antes'    => $datosAntes,
                'datos_despues'  => $datosDespues,
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al registrar auditoría en modelo " . get_class($this) . ": " . $e->getMessage());
        }
    }

    /**
     * Campos que no se deben incluir en el registro de auditoría por ruido o confidencialidad.
     */
    protected function getIgnoredAuditFields(): array
    {
        $defaultIgnored = [
            'creado_en',
            'actualizado_en',
            'created_at',
            'updated_at',
            'ultimo_acceso',
            'contrasena',
            'google2fa_secret',
            'remember_token',
        ];

        if (property_exists($this, 'auditIgnored') && is_array($this->auditIgnored)) {
            return array_merge($defaultIgnored, $this->auditIgnored);
        }

        return $defaultIgnored;
    }

    /**
     * Filtra los atributos eliminando las columnas ignoradas.
     */
    protected function filterAuditAttributes(array $attributes): array
    {
        $ignored = array_flip($this->getIgnoredAuditFields());
        return array_diff_key($attributes, $ignored);
    }
}
