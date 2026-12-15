<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class NextRevalidateService
{
    /**
     * Notifica a Next.js para purgar los tags de caché especificados en su Data Cache.
     *
     * Utiliza un timeout corto de 3s y captura cualquier excepción para no bloquear
     * ni interrumpir los flujos del backend o del panel administrativo si Next.js está apagado.
     *
     * @param array|string $tags Tag o lista de tags a invalidar ('catalogo', 'configuracion', etc.)
     * @return bool True si Next.js confirmó la revalidación, False si falló o no está disponible.
     */
    public function revalidate(array|string $tags): bool
    {
        $url = config('services.next.revalidate_url');
        $secret = config('services.next.revalidate_secret');

        if (app()->environment('testing')) {
            return true;
        }

        if (!$url || !$secret) {
            Log::info('[NextRevalidate] Notificación omitida: URL o secreto no configurados.');
            return false;
        }

        $tagsArray = is_array($tags) ? array_values(array_filter($tags)) : [trim((string) $tags)];

        if (empty($tagsArray)) {
            return false;
        }

        try {
            $response = Http::timeout(3)->post($url, [
                'secret' => $secret,
                'tags' => $tagsArray,
            ]);

            if ($response->successful()) {
                Log::info('[NextRevalidate] Revalidación en Next.js completada con éxito para tags: ' . implode(', ', $tagsArray));
                return true;
            }

            Log::warning('[NextRevalidate] Next.js respondió con estado HTTP ' . $response->status() . ': ' . $response->body());
            return false;
        } catch (\Throwable $e) {
            Log::warning('[NextRevalidate] No se pudo conectar con Next.js para revalidar tags (' . implode(', ', $tagsArray) . '): ' . $e->getMessage());
            return false;
        }
    }
}
