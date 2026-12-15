<?php

namespace App\Providers;

use App\Models\Alquiler;
use App\Models\Inventario;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Venta;
use App\Models\VarianteProducto;
use App\Models\Caja;
use App\Policies\AlquilerPolicy;
use App\Policies\CajaPolicy;
use App\Policies\InventarioPolicy;
use App\Policies\PiezaUnicaPolicy;
use App\Policies\ProductoPolicy;
use App\Policies\VentaPolicy;
use App\Policies\VariantePolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {

    }
    public function boot(): void
    {
        // Soporte para autenticación vía bearer header o cookie de desafío MFA (excluye query string para mitigal CWE-598)
        \Laravel\Sanctum\Sanctum::getAccessTokenFromRequestUsing(function (\Illuminate\Http\Request $request) {
            $token = null;

            if ($bearer = $request->bearerToken()) {
                $token = (string) $bearer;
            } else {
                $mfaCookie = $request->cookie('mfa_challenge_token')
                    ?? $request->cookies->get('mfa_challenge_token');

                if (empty($mfaCookie) && $request->headers->has('cookie')) {
                    $rawCookies = (string) $request->header('cookie');
                    if (preg_match('/mfa_challenge_token=([^;]+)/', $rawCookies, $matches)) {
                        $mfaCookie = urldecode($matches[1]);
                    }
                }

                if (!empty($mfaCookie) && is_string($mfaCookie)) {
                    $mfaCookie = trim($mfaCookie);
                    if (preg_match('/^\d+\|[a-zA-Z0-9]+$/', $mfaCookie)) {
                        $token = $mfaCookie;
                    } else {
                        try {
                            $decrypted = \Illuminate\Support\Facades\Crypt::decrypt($mfaCookie, false);
                            if (!empty($decrypted) && is_string($decrypted)) {
                                if (preg_match('/(\d+\|[a-zA-Z0-9]+)$/', $decrypted, $m)) {
                                    $token = $m[1];
                                } else {
                                    $token = trim($decrypted);
                                }
                            }
                        } catch (\Throwable) {
                            try {
                                $decrypted = \Illuminate\Support\Facades\Crypt::decryptString($mfaCookie);
                                if (!empty($decrypted) && is_string($decrypted)) {
                                    if (preg_match('/(\d+\|[a-zA-Z0-9]+)$/', $decrypted, $m)) {
                                        $token = $m[1];
                                    } else {
                                        $token = trim($decrypted);
                                    }
                                }
                            } catch (\Throwable) {
                                $token = $mfaCookie;
                            }
                        }
                    }
                }
            }

            if (empty($token) || !is_string($token)) {
                return null;
            }

            $token = trim($token);

            // Sanitización preventiva para PostgreSQL (id debe ser numérico si contiene pipe)
            if (str_contains($token, '|')) {
                $parts = explode('|', $token, 2);
                if (!ctype_digit($parts[0])) {
                    if (preg_match('/(\d+)\|([a-zA-Z0-9]+)$/', $token, $matches)) {
                        return $matches[1] . '|' . $matches[2];
                    }
                    return null; // Evitar excepción SQLSTATE[22P02] en PostgreSQL
                }
            }

            return $token;
        });

        // ─── Observers ────────────────────────────────────────────────────────
        \App\Models\Producto::observe(\App\Observers\ProductoObserver::class);
        \App\Models\VarianteProducto::observe(\App\Observers\VarianteProductoObserver::class);
        \App\Models\PiezaUnica::observe(\App\Observers\PiezaUnicaObserver::class);
        \App\Models\FotoProducto::observe(\App\Observers\FotoProductoObserver::class);
        \App\Models\CategoriaInventario::observe(\App\Observers\CategoriaInventarioObserver::class);
        \App\Models\Inventario::observe(\App\Observers\InventarioObserver::class);
        \App\Models\Configuracion::observe(\App\Observers\ConfiguracionObserver::class);
        \App\Models\HeroSlide::observe(\App\Observers\HeroSlideObserver::class);
        \App\Models\Coleccion::observe(\App\Observers\ColeccionObserver::class);


        // ─── Policies ─────────────────────────────────────────────────────────
        // Registro explícito: garantiza resolución correcta independientemente
        // del auto-discovery de Laravel cuando el namespace no sigue la
        // convención estricta App\Models\X → App\Policies\XPolicy.
        Gate::policy(Alquiler::class, AlquilerPolicy::class);
        Gate::policy(Caja::class, CajaPolicy::class);
        Gate::policy(\App\Models\CategoriaInventario::class, \App\Policies\CategoriaInventarioPolicy::class);
        Gate::policy(\App\Models\Compra::class, \App\Policies\CompraPolicy::class);
        Gate::policy(Inventario::class, InventarioPolicy::class);
        Gate::policy(PiezaUnica::class, PiezaUnicaPolicy::class);
        Gate::policy(Producto::class, ProductoPolicy::class);
        Gate::policy(Venta::class, VentaPolicy::class);
        Gate::policy(VarianteProducto::class, VariantePolicy::class);

        // ─── Rate Limiters ────────────────────────────────────────────────────
        RateLimiter::for('login', function (Request $request) {
            $correo = strtolower((string) $request->input('correo'));

            return [
                Limit::perMinute(5)->by($correo . '|' . $request->ip()),
                Limit::perMinute(20)->by($request->ip()),
            ];
        });

        // Escrituras de variantes: 60 operaciones/min por usuario autenticado.
        // Previene abuso de POST/PUT/DELETE en el módulo de inventario.
        RateLimiter::for('variantes-escritura', function (Request $request) {
            return Limit::perMinute(60)
                ->by($request->user()?->id_usuario . '|' . $request->ip());
        });

        // Revertir ventas: operación administrativa sensible.
        // Límite estricto: 10 reversiones/min por usuario + IP.
        RateLimiter::for('ventas-revert', function (Request $request) {
            return Limit::perMinute(10)
                ->by($request->user()?->id_usuario . '|' . $request->ip());
        });

        // Refresco de catálogo público: máximo 2 ejecuciones por minuto (cada 30s) para evitar sobrecargar la BD.
        RateLimiter::for('refresh-catalogo', function (object $job) {
            return Limit::perMinute(2)->by('global');
        });
    }
}