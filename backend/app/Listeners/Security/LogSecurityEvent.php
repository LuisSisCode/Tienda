<?php

namespace App\Listeners\Security;

use App\Events\Security\SecurityEvent;
use App\Models\AuditoriaSeguridad;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;

class LogSecurityEvent implements ShouldQueue
{
    use InteractsWithQueue;

    public function handle(SecurityEvent $event): void
    {
        try {
            AuditoriaSeguridad::create([
                'fecha_hora' => now(),
                'evento' => $event->evento,
                'direccion_ip' => $event->ip,
                'user_agent' => $event->userAgent,
                'sistema_operativo' => $event->os,
                'navegador' => $event->browser,
                'dispositivo' => $event->device,
                'id_usuario_actor' => $event->actorId,
                'id_usuario_afectado' => $event->afectadoId,
                'metadatos_adicionales' => $event->metadatos
            ]);
        } catch (\Throwable $e) {
            Log::error('Error registrando auditoria de seguridad: ' . $e->getMessage(), [
                'exception' => $e,
                'evento' => $event->evento,
                'actorId' => $event->actorId,
                'afectadoId' => $event->afectadoId,
                'metadatos' => $event->metadatos
            ]);
        }
    }
}
