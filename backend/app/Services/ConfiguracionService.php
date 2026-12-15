<?php

namespace App\Services;

use App\Exceptions\ConfiguracionException;
use App\Models\Configuracion;
use App\Services\Auth\HorarioTiendaService;
use App\Services\NextRevalidateService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ConfiguracionService
{
    public const CACHE_TTL = 86400; // 24 horas (invalidación atómica por eventos)

    /**
     * Obtiene la versión actual de la caché de configuración administrativa.
     */
    public static function getCacheVersion(): int
    {
        return (int) Cache::get('admin:config:version', 1);
    }

    /**
     * Invalida de forma atómica todas las capas de caché asociadas a la configuración:
     * - Admin cache (listados y mapas clave-valor)
     * - Public catalog cache
     * - Horario de atención de la tienda
     * - Frontend SSR revalidation (si aplica)
     */
    public static function invalidarCache(): void
    {
        try {
            if (Cache::get('admin:config:version') === null) {
                Cache::forever('admin:config:version', 1);
            } else {
                Cache::increment('admin:config:version');
            }

            if (Cache::get('publico:config:version') === null) {
                Cache::forever('publico:config:version', 1);
            } else {
                Cache::increment('publico:config:version');
            }

            HorarioTiendaService::invalidarCache();

            if (app()->bound(NextRevalidateService::class)) {
                app(NextRevalidateService::class)->revalidate(['configuracion']);
            }
        } catch (\Throwable $e) {
            Log::warning('Error al invalidar caché de configuración: ' . $e->getMessage());
        }
    }

    /**
     * Obtiene todas las configuraciones ordenadas por clave con caché Redis y fallback a BD.
     */
    public function listar(): Collection
    {
        try {
            $version = self::getCacheVersion();
            $cacheKey = "admin:config:v{$version}:all";

            return Cache::remember($cacheKey, self::CACHE_TTL, function () {
                return Configuracion::with('usuario')
                    ->orderBy('clave', 'asc')
                    ->get();
            });
        } catch (\Throwable $e) {
            Log::warning('Fallback a BD en ConfiguracionService@listar: ' . $e->getMessage());
            return Configuracion::with('usuario')
                ->orderBy('clave', 'asc')
                ->get();
        }
    }

    /**
     * Obtiene una configuración específica por su clave con caché Redis y fallback a BD.
     */
    public function obtenerPorClave(string $clave): Configuracion
    {
        $cleanClave = trim($clave);

        try {
            $version = self::getCacheVersion();
            $cacheKey = "admin:config:v{$version}:clave:{$cleanClave}";

            return Cache::remember($cacheKey, self::CACHE_TTL, function () use ($cleanClave) {
                return $this->consultarPorClaveDirecto($cleanClave);
            });
        } catch (\Throwable $e) {
            Log::warning('Fallback a BD en ConfiguracionService@obtenerPorClave: ' . $e->getMessage());
            return $this->consultarPorClaveDirecto($cleanClave);
        }
    }

    /**
     * Helper de alto rendimiento para obtener el valor de una clave sin consultar la BD si ya está en caché.
     */
    public function get(string $clave, mixed $default = null): mixed
    {
        $cleanClave = trim($clave);

        try {
            $version = self::getCacheVersion();
            $cacheKey = "admin:config:v{$version}:map";

            $map = Cache::remember($cacheKey, self::CACHE_TTL, function () {
                return Configuracion::pluck('valor', 'clave')->toArray();
            });

            return $map[$cleanClave] ?? $default;
        } catch (\Throwable $e) {
            Log::warning('Fallback a BD en ConfiguracionService@get: ' . $e->getMessage());
            $val = Configuracion::where('clave', $cleanClave)->value('valor');
            return $val ?? $default;
        }
    }

    private function consultarPorClaveDirecto(string $cleanClave): Configuracion
    {
        $configuracion = Configuracion::with('usuario')
            ->where('clave', $cleanClave)
            ->first();

        if (!$configuracion) {
            $configuracion = new Configuracion([
                'clave' => $cleanClave,
                'valor' => null,
                'descripcion' => ucfirst(str_replace('_', ' ', $cleanClave)),
            ]);
        }

        return $configuracion;
    }

    /**
     * Actualiza el valor de una configuración (o la crea si no existía), registra la auditoría
     * e invalida atómicamente la caché en Redis.
     *
     * @throws ConfiguracionException
     */
    public function actualizarConfiguracion(string $clave, ?string $valor, ?int $idUsuario): Configuracion
    {
        $cleanClave = trim($clave);

        $resultado = DB::transaction(function () use ($cleanClave, $valor, $idUsuario) {
            $configuracion = Configuracion::firstOrNew(['clave' => $cleanClave]);

            $valorAnterior = $configuracion->exists ? $configuracion->valor : null;
            $nuevoValor = is_null($valor) ? null : trim($valor);

            $usuarioValido = null;
            if ($idUsuario && DB::table('usuarios')->where('id_usuario', $idUsuario)->exists()) {
                $usuarioValido = $idUsuario;
            } elseif ($configuracion->id_usuario && DB::table('usuarios')->where('id_usuario', $configuracion->id_usuario)->exists()) {
                $usuarioValido = $configuracion->id_usuario;
            }

            $configuracion->valor = $nuevoValor;
            $configuracion->id_usuario = $usuarioValido;
            if (!$configuracion->exists && empty($configuracion->descripcion)) {
                $configuracion->descripcion = ucfirst(str_replace('_', ' ', $cleanClave));
            }
            $configuracion->save();

            Log::info("Configuración \"{$cleanClave}\" actualizada a través del Servicio", [
                'clave'          => $cleanClave,
                'valor_anterior' => $valorAnterior,
                'valor_nuevo'    => $nuevoValor,
                'usuario_id'     => $usuarioValido,
            ]);

            return $configuracion->fresh()->load('usuario');
        });

        // Invalidar caché Redis inmediatamente después del commit transaccional
        self::invalidarCache();

        return $resultado;
    }
}
