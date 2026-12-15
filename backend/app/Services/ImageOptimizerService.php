<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Encoders\WebpEncoder;
use Intervention\Image\ImageManager;

class ImageOptimizerService
{
    private ?ImageManager $manager = null;

    public function __construct()
    {
        // Inicialización diferida (lazy) para que la falta de GD o Imagick
        // no rompa la inyección de dependencias en servicios ni consultas de listado.
    }

    /**
     * Obtiene la instancia de ImageManager si GD o Imagick están disponibles en el entorno.
     */
    private function getManager(): ?ImageManager
    {
        if ($this->manager !== null) {
            return $this->manager;
        }

        if (extension_loaded('gd')) {
            $this->manager = new ImageManager(new \Intervention\Image\Drivers\Gd\Driver());
        } elseif (extension_loaded('imagick')) {
            $this->manager = new ImageManager(new \Intervention\Image\Drivers\Imagick\Driver());
        }

        return $this->manager;
    }

    /**
     * Obtiene el disco de almacenamiento configurado.
     * Si 'r2' está configurado con credenciales, usa 'r2'.
     * Si no, usa 'public' (storage/app/public) para permitir URLs públicas sin fallar.
     */
    public function getDisk(): string
    {
        $default = config('filesystems.default', 'local');
        if ($default === 'r2' || $default === 's3' || $default === 'public') {
            return $default;
        }

        // Si R2 está provisto de credenciales en .env
        if (config('filesystems.disks.r2.key') && config('filesystems.disks.r2.bucket')) {
            return 'r2';
        }

        // Por defecto usar 'public' para servir URLs accesibles (/storage/...) en lugar de 'local' privado
        return 'public';
    }

    /**
     * Optimiza y codifica una imagen cargada a formato WebP.
     *
     * @param UploadedFile $file     Archivo de imagen cargado
     * @param int          $maxWidth Ancho máximo para redimensionar (manteniendo aspecto)
     * @param int          $quality  Calidad de compresión WebP (1-100)
     */
    public function optimizarImagen(UploadedFile $file, int $maxWidth = 800, int $quality = 75): string
    {
        if (!$file->isValid()) {
            throw new \InvalidArgumentException("El archivo subido no es válido o supera el tamaño máximo permitido por PHP.");
        }

        $path = $file->getRealPath() ?: $file->getPathname();
        $content = @file_get_contents($path);

        if ($content === false || strlen($content) === 0) {
            $content = $file->getContent();
        }

        // FAST-PATH: Si la imagen ya viene optimizada desde el cliente en formato WebP (< 800KB)
        // Se verifica la firma binaria real (magic bytes RIFF...WEBP) y que su tamaño sea <= 800KB
        if (strlen($content) > 12 && strlen($content) <= 800 * 1024 && substr($content, 0, 4) === 'RIFF' && substr($content, 8, 4) === 'WEBP') {
            return $content;
        }

        $manager = $this->getManager();
        if (!$manager) {
            Log::warning("Extensiones GD e Imagick no disponibles en PHP. Guardando imagen sin procesar por Intervention Image.");
            return $content;
        }

        try {
            $img = $manager->decodeBinary($content);
            $img->orient();
            $img->scaleDown(width: $maxWidth);

            return (string) $img->encode(new WebpEncoder($quality));
        } catch (\Throwable $e) {
            Log::warning("Intervention Image fallback a contenido directo: " . $e->getMessage());
            if (!empty($content)) {
                return $content;
            }
            throw new \RuntimeException("Error al procesar la imagen: " . $e->getMessage(), 0, $e);
        }
    }

    /**
     * Sube y reemplaza la imagen de una Categoría principal (Inventario) a R2 / Storage.
     * Ruta: categorias/{id_inventario}-{slug_inventario}/portada_{hash}.webp
     */
    public function subirImagenCategoria(
        UploadedFile $file,
        int $idInventario,
        string $nombreInventario,
        ?string $urlAnterior = null
    ): string {
        $disk = $this->getDisk();

        if ($urlAnterior) {
            $this->eliminarArchivoPorUrl($urlAnterior);
        }

        $webpData = $this->optimizarImagen($file, maxWidth: 800, quality: 75);
        $slug = Str::slug($nombreInventario);
        $hash = Str::random(12);
        $path = "categorias/{$idInventario}-{$slug}/portada_{$hash}.webp";

        $exito = Storage::disk($disk)->put($path, $webpData, 'public');
        if (!$exito) {
            Log::error("Fallo al guardar imagen: {$path}");
            throw new \RuntimeException("No se pudo guardar la imagen de categoría.");
        }

        try {
            return Storage::disk($disk)->url($path);
        } catch (\Throwable) {
            return "/storage/" . ltrim($path, '/');
        }
    }

    /**
     * Sube y reemplaza la imagen de una Subcategoría (CategoriaInventario) a R2 / Storage.
     * Ruta: categorias/{id_inventario}-{slug_inventario}/subcategorias/{id_categoria}-{slug_subcategoria}/portada_{hash}.webp
     */
    public function subirImagenSubcategoria(
        UploadedFile $file,
        int $idInventario,
        string $nombreInventario,
        int $idCategoria,
        string $nombreCategoria,
        ?string $urlAnterior = null
    ): string {
        $disk = $this->getDisk();

        if ($urlAnterior) {
            $this->eliminarArchivoPorUrl($urlAnterior);
        }

        $webpData = $this->optimizarImagen($file, maxWidth: 800, quality: 75);
        $invSlug = Str::slug($nombreInventario);
        $catSlug = Str::slug($nombreCategoria);
        $hash = Str::random(12);
        $path = "categorias/{$idInventario}-{$invSlug}/subcategorias/{$idCategoria}-{$catSlug}/portada_{$hash}.webp";

        $exito = Storage::disk($disk)->put($path, $webpData, 'public');
        if (!$exito) {
            Log::error("Fallo al guardar imagen: {$path}");
            throw new \RuntimeException("No se pudo guardar la imagen de subcategoría.");
        }

        try {
            return Storage::disk($disk)->url($path);
        } catch (\Throwable) {
            return "/storage/" . ltrim($path, '/');
        }
    }

    /**
     * Sube y reemplaza una imagen de Producto a R2 / Storage.
     * Ruta: productos/{id_producto}/{tipo_foto}_{hash}.webp
     */
    public function subirImagenProducto(
        UploadedFile $file,
        int $idProducto,
        string $tipoFoto,
        ?string $urlAnterior = null
    ): string {
        $disk = $this->getDisk();

        if ($urlAnterior) {
            $this->eliminarArchivoPorUrl($urlAnterior);
        }

        $webpData = $this->optimizarImagen($file, maxWidth: 1200, quality: 80);
        $hash = Str::random(12);
        $path = "productos/{$idProducto}/{$tipoFoto}_{$hash}.webp";

        $exito = Storage::disk($disk)->put($path, $webpData, 'public');
        if (!$exito) {
            Log::error("Fallo al guardar imagen de producto: {$path}");
            throw new \RuntimeException("No se pudo guardar la imagen de producto.");
        }

        try {
            return Storage::disk($disk)->url($path);
        } catch (\Throwable) {
            return "/storage/" . ltrim($path, '/');
        }
    }

    /**
     * Sube y reemplaza una imagen de Hero (Portada Web) a R2 / Storage.
     * Ruta: contenido/hero/{posicion}_{hash}.webp
     */
    public function subirImagenHero(
        UploadedFile $file,
        string $posicion = 'slide',
        ?string $urlAnterior = null
    ): string {
        $disk = $this->getDisk();

        if ($urlAnterior) {
            $this->eliminarArchivoPorUrl($urlAnterior);
        }

        $webpData = $this->optimizarImagen($file, maxWidth: 1600, quality: 85);
        $hash = Str::random(12);
        $pos = Str::slug($posicion);
        $path = "contenido/hero/{$pos}_{$hash}.webp";

        $exito = Storage::disk($disk)->put($path, $webpData, 'public');
        if (!$exito) {
            Log::error("Fallo al guardar imagen de hero: {$path}");
            throw new \RuntimeException("No se pudo guardar la imagen del banner.");
        }

        if ($disk === 'public') {
            return "/storage/" . ltrim($path, '/');
        }

        try {
            return Storage::disk($disk)->url($path);
        } catch (\Throwable) {
            return "/storage/" . ltrim($path, '/');
        }
    }

    /**
     * Sube y reemplaza una imagen de Colección a R2 / Storage.
     * Ruta: contenido/colecciones/{slug}_{hash}.webp
     */
    public function subirImagenColeccion(
        UploadedFile $file,
        string $titulo,
        ?string $urlAnterior = null
    ): string {
        $disk = $this->getDisk();

        if ($urlAnterior) {
            $this->eliminarArchivoPorUrl($urlAnterior);
        }

        $webpData = $this->optimizarImagen($file, maxWidth: 1200, quality: 80);
        $hash = Str::random(12);
        $slug = Str::slug($titulo) ?: 'coleccion';
        $path = "contenido/colecciones/{$slug}_{$hash}.webp";

        $exito = Storage::disk($disk)->put($path, $webpData, 'public');
        if (!$exito) {
            Log::error("Fallo al guardar imagen de colección: {$path}");
            throw new \RuntimeException("No se pudo guardar la imagen de colección.");
        }

        if ($disk === 'public') {
            return "/storage/" . ltrim($path, '/');
        }

        try {
            return Storage::disk($disk)->url($path);
        } catch (\Throwable) {
            return "/storage/" . ltrim($path, '/');
        }
    }

    public function eliminarArchivoPorUrl(?string $url): void
    {
        if (empty($url)) {
            return;
        }

        $disk = $this->getDisk();
        $path = $this->extraerPathDeUrl($url);

        if ($path) {
            try {
                Storage::disk($disk)->delete($path);
            } catch (\Exception $e) {
                Log::warning("No se pudo eliminar el archivo de R2 ($path): " . $e->getMessage());
            }
        }
    }

    /**
     * Elimina un directorio completo (y todo su contenido) en R2.
     */
    public function eliminarDirectorio(string $directoryPath): void
    {
        if (empty($directoryPath)) {
            return;
        }

        $disk = $this->getDisk();

        try {
            Storage::disk($disk)->deleteDirectory($directoryPath);
        } catch (\Exception $e) {
            Log::warning("No se pudo eliminar el directorio de R2 ($directoryPath): " . $e->getMessage());
        }
    }

    /**
     * Extrae la ruta relativa de un objeto en el bucket desde su URL completa.
     */
    public function extraerPathDeUrl(string $url): ?string
    {
        $parsedPath = parse_url($url, PHP_URL_PATH);
        if (!$parsedPath) {
            return null;
        }

        $path = ltrim($parsedPath, '/');
        $disk = $this->getDisk();
        $bucket = config("filesystems.disks.{$disk}.bucket");

        if ($bucket && Str::startsWith($path, $bucket . '/')) {
            $path = Str::after($path, $bucket . '/');
        }

        return $path;
    }

    /**
     * Verifica mediante firma binaria (magic bytes) si un archivo es un WebP legítimo.
     * Encabezado WebP: primeros 4 bytes = 'RIFF', bytes 8-11 = 'WEBP'.
     */
    private function esWebpValido(string $filePath): bool
    {
        $handle = @fopen($filePath, 'rb');
        if (!$handle) {
            return false;
        }

        $header = fread($handle, 12);
        fclose($handle);

        return (strlen($header) === 12 && substr($header, 0, 4) === 'RIFF' && substr($header, 8, 4) === 'WEBP');
    }
}
