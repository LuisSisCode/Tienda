<?php

namespace App\Mail\Concerns;

trait RendersCompiledMailTemplate
{
    /**
     * Cache estática en memoria para evitar llamadas continuas a file_get_contents() en disco.
     * @var array<string, string>
     */
    protected static array $templateMemoryCache = [];

    /**
     * Contador de lecturas a disco para observabilidad y pruebas de rendimiento.
     */
    public static int $diskReadCount = 0;

    /**
     * Carga y renderiza una plantilla de correo HTML compilada desde React Email con sustitución de tokens.
     */
    protected function renderCompiledTemplate(string $templateName, array $replacements): string
    {
        if (!isset(self::$templateMemoryCache[$templateName])) {
            $path = resource_path("mail-compiled/{$templateName}.html");

            if (!file_exists($path)) {
                throw new \RuntimeException("Plantilla de correo compilada no encontrada: [{$path}]. Ejecute 'npm run build:emails' en el frontend.");
            }

            self::$templateMemoryCache[$templateName] = file_get_contents($path);
            self::$diskReadCount++;
        }

        return str_replace(array_keys($replacements), array_values($replacements), self::$templateMemoryCache[$templateName]);
    }

    /**
     * Limpia la caché en memoria y resetea el contador (útil en tests o recargas de worker).
     */
    public static function clearTemplateMemoryCache(): void
    {
        self::$templateMemoryCache = [];
        self::$diskReadCount = 0;
    }

    /**
     * Retorna el número de veces que se ha leído una plantilla desde disco.
     */
    public static function getDiskReadCount(): int
    {
        return self::$diskReadCount;
    }
}
