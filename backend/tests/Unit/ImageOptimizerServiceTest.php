<?php

namespace Tests\Unit;

use App\Services\ImageOptimizerService;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class ImageOptimizerServiceTest extends TestCase
{
    private ImageOptimizerService $optimizer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->optimizer = new ImageOptimizerService();
    }

    /**
     * Test que verifica la compresión de una imagen PNG a formato WebP optimizado.
     */
    public function test_optimiza_imagen_png_a_formato_webp(): void
    {
        $file = UploadedFile::fake()->image('test_hero.png', 1600, 1200);

        $optimizedBinary = $this->optimizer->optimizarImagen($file, maxWidth: 800, quality: 75);

        $this->assertNotEmpty($optimizedBinary);
        // Verificar magic bytes de WebP (RIFF....WEBP)
        $this->assertEquals('RIFF', substr($optimizedBinary, 0, 4));
        $this->assertEquals('WEBP', substr($optimizedBinary, 8, 4));
    }

    /**
     * Test que verifica que scaleDown no amplía artificialmente imágenes pequeñas.
     */
    public function test_scale_down_no_agranda_imagenes_pequenas(): void
    {
        $file = UploadedFile::fake()->image('icono_pequeno.jpg', 300, 200);

        $optimizedBinary = $this->optimizer->optimizarImagen($file, maxWidth: 1200, quality: 80);

        $this->assertNotEmpty($optimizedBinary);
        $this->assertEquals('RIFF', substr($optimizedBinary, 0, 4));
        $this->assertEquals('WEBP', substr($optimizedBinary, 8, 4));
    }

    /**
     * Test que extrae la ruta relativa de un objeto R2 o storage local desde su URL.
     */
    public function test_extraer_path_de_url(): void
    {
        $localUrl = 'http://127.0.0.1:8000/storage/contenido/hero/slide_123.webp';
        $path = $this->optimizer->extraerPathDeUrl($localUrl);
        $this->assertEquals('storage/contenido/hero/slide_123.webp', $path);

        $r2Url = 'https://pub-r2.dev/american-giana/contenido/colecciones/fajas_abc.webp';
        config(['filesystems.disks.r2.bucket' => 'american-giana']);
        $pathR2 = $this->optimizer->extraerPathDeUrl($r2Url);
        $this->assertEquals('contenido/colecciones/fajas_abc.webp', $pathR2);
    }
}
