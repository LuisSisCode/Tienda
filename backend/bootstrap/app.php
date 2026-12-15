<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;

// Garantizar directorio temporal escribible en Windows (evita fallo en php://temp al superar 2MB)
if (!is_writable(sys_get_temp_dir())) {
    $fallbackTmp = (is_dir('C:\Temp') && is_writable('C:\Temp'))
        ? 'C:\Temp'
        : __DIR__ . '/../storage/framework';
    putenv("TMP={$fallbackTmp}");
    putenv("TEMP={$fallbackTmp}");
}

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->redirectGuestsTo(function (Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return null;
            }
            return null; // En una API pura, nunca se redirige a login HTML
        });

        $trustedProxies = env('TRUSTED_PROXIES');
        if ($trustedProxies !== null && $trustedProxies !== '') {
            $proxies = str_contains($trustedProxies, ',')
                ? array_map('trim', explode(',', $trustedProxies))
                : $trustedProxies;
            $middleware->trustProxies(at: $proxies);
        } else {
            // Default seguro para Docker / redes locales / VPC privadas
            $middleware->trustProxies(at: [
                '127.0.0.1',
                '10.0.0.0/8',
                '172.16.0.0/12',
                '192.168.0.0/16',
            ]);
        }

        $middleware->encryptCookies(except: [
            'trusted_device_token',
            'mfa_challenge_token',
        ]);

        $middleware->statefulApi();

        $middleware->api(prepend: [
            \Illuminate\Http\Middleware\HandleCors::class,
        ]);

        $middleware->api(append: [
            \App\Http\Middleware\ExtractMfaChallengeTokenFromCookie::class,
        ]);

        $middleware->alias([
            'extract_mfa_token' => \App\Http\Middleware\ExtractMfaChallengeTokenFromCookie::class,
            'check_permission' => \App\Http\Middleware\CheckPermission::class,
            'ensure_password_changed' => \App\Http\Middleware\EnsurePasswordIsChanged::class,
            'ensure_active_account' => \App\Http\Middleware\EnsureAccountIsActive::class,
            'ensure_store_schedule' => \App\Http\Middleware\EnsureStoreSchedule::class,
            'public_cache' => \App\Http\Middleware\AddPublicCacheHeaders::class,
            'force_json' => \App\Http\Middleware\ForceJsonResponse::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->report(function (\Throwable $e) {
            if (app()->environment('local')) {
                $red = "\033[1;37;41m";
                $yellow = "\033[1;33m";
                $reset = "\033[0m";
                $msg = "\n{$red} ❌ [ERROR BACKEND] " . get_class($e) . " {$reset}\n"
                    . "{$yellow}Mensaje:{$reset} " . $e->getMessage() . "\n"
                    . "{$yellow}Archivo:{$reset} " . $e->getFile() . ":" . $e->getLine() . "\n\n";
                @file_put_contents('php://stderr', $msg);
            }
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'No autenticado.',
                ], 401);
            }
        });

        $exceptions->render(function (\Illuminate\Http\Exceptions\ThrottleRequestsException|\Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $retryAfter = $e->getHeaders()['Retry-After'] ?? null;
                $mensaje = $retryAfter
                    ? "Demasiados intentos. Por favor espera {$retryAfter} segundos antes de volver a intentarlo."
                    : 'Demasiados intentos de acceso. Por motivos de seguridad, por favor espera un momento antes de volver a intentarlo.';

                return response()->json([
                    'success' => false,
                    'message' => $mensaje,
                ], 429, $e->getHeaders());
            }
        });
    })->create();