<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyInternalServiceKey
{
    /**
     * Handle an incoming request from internal microservices.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $expectedKey = config('services.reports.laravel_internal_key', 'laravel_internal_secret_key_2026');
        
        $authHeader = $request->header('Authorization');
        $token = null;
        if ($authHeader && str_starts_with($authHeader, 'Bearer ')) {
            $token = substr($authHeader, 7);
        } elseif ($request->header('X-Internal-API-Key')) {
            $token = $request->header('X-Internal-API-Key');
        }

        if (!$token || !hash_equals($expectedKey, $token)) {
            return response()->json([
                'error'   => 'unauthorized',
                'message' => 'Acceso no autorizado al servicio interno de datos de American Giana'
            ], Response::HTTP_UNAUTHORIZED);
        }

        return $next($request);
    }
}
