<?php

namespace App\Services\Auth;

use PragmaRX\Google2FA\Google2FA;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;

class GoogleAuthenticatorService
{
    private Google2FA $google2fa;

    public function __construct()
    {
        $this->google2fa = new Google2FA();
    }

    /**
     * Genera un nuevo secreto Base32 válido para TOTP.
     */
    public function generateSecret(): string
    {
        return $this->google2fa->generateSecretKey();
    }

    /**
     * Genera el código QR como imagen SVG codificada en base64,
     * lista para usarse directamente en un <img src="...">.
     */
    public function getQrCodeUrl(string $label, string $secret, string $issuer): string
    {
        $otpauthUrl = $this->google2fa->getQRCodeUrl($issuer, $label, $secret);

        $renderer = new ImageRenderer(
            new RendererStyle(240),
            new SvgImageBackEnd()
        );
        $writer = new Writer($renderer);
        $svgImage = $writer->writeString($otpauthUrl);

        return 'data:image/svg+xml;base64,' . base64_encode($svgImage);
    }

    /**
     * Verifica un código OTP contra el secreto, con tolerancia
     * de +/- $window pasos de 30 segundos (drift de reloj).
     */
    public function verify(string $secret, string $code, int $window = 1): bool
    {
        return $this->google2fa->verifyKey($secret, $code, $window);
    }
}