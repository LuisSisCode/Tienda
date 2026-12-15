<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Symfony\Component\HttpFoundation\Response;

class ExtractMfaChallengeTokenFromCookie
{
    /**
     * Handle an incoming request.
     *
     * Si la petición no tiene cabecera Authorization pero contiene la cookie httpOnly
     * 'mfa_challenge_token', inyecta la cabecera Authorization Bearer para que
     * Laravel Sanctum autentique la sesión temporal de forma transparente tras recargas (F5).
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->bearerToken()) {
            $token = $request->cookie('mfa_challenge_token')
                ?? $request->cookies->get('mfa_challenge_token');

            if (empty($token) && $request->headers->has('cookie')) {
                $rawCookies = (string) $request->header('cookie');
                if (preg_match('/mfa_challenge_token=([^;]+)/', $rawCookies, $matches)) {
                    $token = urldecode($matches[1]);
                }
            }

            if (!empty($token) && is_string($token)) {
                if (preg_match('/^\d+\|[a-zA-Z0-9]+$/', $token)) {
                    $validToken = $token;
                } else {
                    try {
                        $decrypted = Crypt::decrypt($token, false);
                        if (!empty($decrypted) && is_string($decrypted)) {
                            if (preg_match('/(\d+\|[a-zA-Z0-9]+)$/', $decrypted, $m)) {
                                $validToken = $m[1];
                            } else {
                                $validToken = trim($decrypted);
                            }
                        }
                    } catch (\Throwable) {
                        try {
                            $decrypted = Crypt::decryptString($token);
                            if (!empty($decrypted) && is_string($decrypted)) {
                                if (preg_match('/(\d+\|[a-zA-Z0-9]+)$/', $decrypted, $m)) {
                                    $validToken = $m[1];
                                } else {
                                    $validToken = trim($decrypted);
                                }
                            }
                        } catch (\Throwable) {
                            $validToken = $token;
                        }
                    }
                }

                if (!empty($validToken)) {
                    if (str_contains($validToken, '|')) {
                        $parts = explode('|', $validToken, 2);
                        if (ctype_digit($parts[0])) {
                            $request->headers->set('Authorization', 'Bearer ' . $validToken);
                            $request->server->set('HTTP_AUTHORIZATION', 'Bearer ' . $validToken);
                        }
                    } else {
                        $request->headers->set('Authorization', 'Bearer ' . $validToken);
                        $request->server->set('HTTP_AUTHORIZATION', 'Bearer ' . $validToken);
                    }
                }
            }
        }

        return $next($request);
    }
}
