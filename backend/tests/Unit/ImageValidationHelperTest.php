<?php

namespace Tests\Unit;

use App\Helpers\ImageValidationHelper;
use PHPUnit\Framework\TestCase;

class ImageValidationHelperTest extends TestCase
{
    public function test_detects_test_or_invalid_assets(): void
    {
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset(null));
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset(''));
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset('https://via.placeholder.com/150'));
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset('http://example.com/dummy.jpg'));
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset('test.jpg'));
        $this->assertTrue(ImageValidationHelper::isTestOrInvalidAsset('meme_cat.png'));
    }

    public function test_allows_valid_product_image_urls(): void
    {
        $this->assertFalse(ImageValidationHelper::isTestOrInvalidAsset('https://pub-6a5f6fee314c4f78971084e5aa8f7357.r2.dev/productos/1/frente_nyANxKPUHY9C.webp'));
        $this->assertFalse(ImageValidationHelper::isTestOrInvalidAsset('/storage/productos/346/frente_sBij3aJZsaAk.webp'));
    }

    public function test_formats_valid_photo_urls(): void
    {
        $this->assertNull(ImageValidationHelper::formatPhotoUrl('https://via.placeholder.com/150'));
        $this->assertNull(ImageValidationHelper::formatPhotoUrl(''));

        $fullUrl = 'https://pub-6a5f6fee314c4f78971084e5aa8f7357.r2.dev/productos/1/frente.webp';
        $this->assertEquals($fullUrl, ImageValidationHelper::formatPhotoUrl($fullUrl));
    }
}
