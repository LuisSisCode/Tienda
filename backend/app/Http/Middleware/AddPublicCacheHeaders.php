<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AddPublicCacheHeaders
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        // Solo aplicar a respuestas exitosas (2xx)
        if ($response->isSuccessful()) {
            $content = $response->getContent();
            $etag = md5($content);

            // Configurar ETag y Cache-Control
            $response->headers->set('ETag', '"' . $etag . '"');
            $response->headers->set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=300');

            // Verificar cabecera If-None-Match
            $ifNoneMatch = $request->header('If-None-Match');
            if ($ifNoneMatch) {
                $cleanedIfNoneMatch = str_replace('W/', '', $ifNoneMatch);
                $cleanedIfNoneMatch = trim($cleanedIfNoneMatch, '" ');

                if ($cleanedIfNoneMatch === $etag || $ifNoneMatch === '*') {
                    $response->setStatusCode(Response::HTTP_NOT_MODIFIED);
                    $response->setContent('');
                }
            }
        }

        return $response;
    }
}
