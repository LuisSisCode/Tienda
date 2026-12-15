<?php

namespace App\Helpers;

class ImageValidationHelper
{
    /**
     * Patrones o palabras clave asociadas a assets de prueba, memes o placeholders.
     */
    private const TEST_PATTERNS = [
        'placeholder',
        'via.placeholder',
        'dummy',
        'lorempicsum',
        'picsum.photos',
        'unsplash.com',
        'test.jpg',
        'test.png',
        'sample.jpg',
        'sample.png',
        'sample_image',
        'meme',
        'example.com',
        'fake_image',
    ];

    /**
     * Determina si una URL o nombre de archivo es nulo, vacío o corresponde a un asset de prueba.
     */
    public static function isTestOrInvalidAsset(?string $url): bool
    {
        if (is_null($url) || trim($url) === '') {
            return true;
        }

        $cleanUrl = strtolower(trim($url));

        foreach (self::TEST_PATTERNS as $pattern) {
            if (str_contains($cleanUrl, $pattern)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Retorna la URL formateada adecuadamente si es un asset real,
     * o NULL si es un asset de prueba, vacío o inválido.
     */
    public static function formatPhotoUrl(?string $url): ?string
    {
        if (self::isTestOrInvalidAsset($url)) {
            return null;
        }

        $trimmed = trim($url);

        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://')) {
            return $trimmed;
        }

        // Si es una ruta relativa de Cloudflare R2
        if (str_starts_with($trimmed, 'categorias/') || str_starts_with($trimmed, 'productos/')) {
            $r2Url = config('filesystems.disks.r2.url');
            if ($r2Url) {
                return rtrim($r2Url, '/') . '/' . ltrim($trimmed, '/');
            }
        }

        return asset(ltrim($trimmed, '/'));
    }
}
