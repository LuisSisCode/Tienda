<?php

namespace App\Services\Auth;

use App\Events\Security\SecurityEvent;
use App\Models\DispositivoConfiable;
use App\Models\Usuario;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

class DispositivoConfiableService
{
    const DURACION_DIAS = 90;
    const DURACION_MINUTOS = 90 * 24 * 60; // 129,600 minutos

    /**
     * Extrae y descifra (si aplica) el token de dispositivo de confianza desde la petición HTTP.
     */
    public function extraerTokenCookie(Request $request): ?string
    {
        $token = $request->cookie('trusted_device_token')
            ?? $request->cookies->get('trusted_device_token');

        if (empty($token) && $request->headers->has('cookie')) {
            $rawCookies = (string) $request->header('cookie');
            if (preg_match('/trusted_device_token=([^;]+)/', $rawCookies, $matches)) {
                $token = urldecode($matches[1]);
            }
        }

        if (empty($token) || !is_string($token)) {
            return null;
        }

        $token = trim($token);

        // Si ya es el token alfanumérico en texto plano de 64 caracteres
        if (preg_match('/^[a-zA-Z0-9]{64}$/', $token)) {
            return $token;
        }

        // Si la cookie vino cifrada por algún proxy o middleware previo
        try {
            $decrypted = Crypt::decrypt($token, false);
            if (!empty($decrypted) && is_string($decrypted)) {
                if (preg_match('/[a-zA-Z0-9]{64}$/', $decrypted, $m)) {
                    return $m[0];
                }
                return trim($decrypted);
            }
        } catch (\Throwable) {
            try {
                $decrypted = Crypt::decryptString($token);
                if (!empty($decrypted) && is_string($decrypted)) {
                    if (preg_match('/[a-zA-Z0-9]{64}$/', $decrypted, $m)) {
                        return $m[0];
                    }
                    return trim($decrypted);
                }
            } catch (\Throwable) {
                // No descifrable, retornar string original
            }
        }

        return $token;
    }

    /**
     * Verifica si el token recibido en la cookie corresponde a un dispositivo de confianza activo y vigente.
     */
    public function verificarDispositivo(Usuario $usuario, ?string $rawToken): bool
    {
        if (empty($rawToken) || !is_string($rawToken)) {
            return false;
        }

        $tokenHash = hash('sha256', $rawToken);

        $dispositivo = DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->where('device_token_hash', $tokenHash)
            ->first();

        if (!$dispositivo) {
            return false;
        }

        // Si ya fue revocado o superó los 90 días de inactividad
        if (!$dispositivo->esValido()) {
            if ($dispositivo->revoked_at === null) {
                $dispositivo->update(['revoked_at' => now()]);
            }
            return false;
        }

        // Comparación segura en tiempo constante
        if (!hash_equals($dispositivo->device_token_hash, $tokenHash)) {
            return false;
        }

        // Actualizar last_used_at para mantener vigente el dispositivo
        $dispositivo->update(['last_used_at' => now()]);

        return true;
    }

    /**
     * Registra un nuevo dispositivo de confianza para el usuario y retorna el token en texto plano.
     */
    public function registrarDispositivo(Usuario $usuario, ?string $userAgent, ?string $ip): string
    {
        $rawToken = Str::random(64);
        $tokenHash = hash('sha256', $rawToken);

        DispositivoConfiable::create([
            'id_usuario'        => $usuario->id_usuario,
            'device_token_hash' => $tokenHash,
            'user_agent'        => $userAgent ? substr($userAgent, 0, 500) : null,
            'ip_registro'       => $ip ? substr($ip, 0, 45) : null,
            'last_used_at'      => now(),
            'revoked_at'        => null,
        ]);

        event(new SecurityEvent(
            evento: 'TRUSTED_DEVICE_REGISTERED',
            actorId: $usuario->id_usuario,
            afectadoId: null,
            metadatos: [
                'ip'         => $ip,
                'user_agent' => $userAgent,
            ]
        ));

        return $rawToken;
    }

    /**
     * Genera la cookie HTTP-Only y segura para el navegador.
     */
    public function crearCookieDispositivo(string $rawToken): Cookie
    {
        return cookie(
            name: 'trusted_device_token',
            value: $rawToken,
            minutes: self::DURACION_MINUTOS,
            path: '/',
            domain: null,
            secure: config('session.secure', null),
            httpOnly: true,
            raw: false,
            sameSite: 'Lax'
        );
    }

    /**
     * Genera la cookie de expiración inmediata para eliminarla del cliente.
     */
    public function olvidarCookieDispositivo(): Cookie
    {
        return cookie()->forget('trusted_device_token');
    }

    /**
     * Revoca el dispositivo asociado a la cookie del usuario en la sesión actual.
     */
    public function revocarDispositivoActual(Usuario $usuario, ?string $rawToken): void
    {
        if (empty($rawToken)) {
            return;
        }

        $tokenHash = hash('sha256', $rawToken);

        DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->where('device_token_hash', $tokenHash)
            ->whereNull('revoked_at')
            ->update(['revoked_at' => now()]);
    }

    /**
     * Revoca un dispositivo específico por su ID garantizando pertenencia al usuario.
     */
    public function revocarDispositivoPorId(Usuario $usuario, int $idDispositivo): bool
    {
        $dispositivo = DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->where('id_dispositivo', $idDispositivo)
            ->first();

        if (!$dispositivo) {
            return false;
        }

        $dispositivo->update(['revoked_at' => now()]);

        event(new SecurityEvent(
            evento: 'TRUSTED_DEVICE_REVOKED',
            actorId: $usuario->id_usuario,
            afectadoId: null,
            metadatos: [
                'id_dispositivo' => $idDispositivo,
            ]
        ));

        return true;
    }

    /**
     * Revoca todos los otros dispositivos de confianza del usuario (ej. al cambiar contraseña).
     */
    public function revocarOtrosDispositivos(Usuario $usuario, ?string $rawTokenActual = null): void
    {
        $query = DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->whereNull('revoked_at');

        if (!empty($rawTokenActual)) {
            $currentHash = hash('sha256', $rawTokenActual);
            $query->where('device_token_hash', '!=', $currentHash);
        }

        $query->update(['revoked_at' => now()]);
    }

    /**
     * Lista los dispositivos activos del usuario indicando cuál corresponde al dispositivo actual.
     *
     * @return array<int, array{id_dispositivo: int, user_agent: ?string, ip_registro: ?string, creado_en: ?string, last_used_at: ?string, es_actual: bool}>
     */
    public function listarDispositivos(Usuario $usuario, ?string $rawTokenActual = null): array
    {
        $currentHash = !empty($rawTokenActual) ? hash('sha256', $rawTokenActual) : null;

        $dispositivos = DispositivoConfiable::where('id_usuario', $usuario->id_usuario)
            ->activo()
            ->orderByDesc('last_used_at')
            ->get();

        return $dispositivos->map(function (DispositivoConfiable $d) use ($currentHash) {
            return [
                'id_dispositivo' => $d->id_dispositivo,
                'user_agent'     => $d->user_agent,
                'ip_registro'    => $d->ip_registro,
                'creado_en'      => $d->creado_en?->toIso8601String(),
                'last_used_at'   => $d->last_used_at?->toIso8601String(),
                'es_actual'      => $currentHash !== null && hash_equals($d->device_token_hash, $currentHash),
            ];
        })->values()->toArray();
    }

    /**
     * Limpia registros de dispositivos revocados o inactivos hace más de $diasInactividad días.
     */
    public function limpiarExpirados(int $diasInactividad = 180): int
    {
        return DispositivoConfiable::where(function ($query) use ($diasInactividad) {
            $query->whereNotNull('revoked_at')
                ->orWhere('last_used_at', '<', now()->subDays($diasInactividad));
        })->delete();
    }
}
