<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Services\Auth\AuthService;
use App\Services\Auth\PasswordValidationService;

class OtpGeneratorSecurityTest extends TestCase
{
    private AuthService $authService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->authService = app(AuthService::class);
    }

    /**
     * Prueba la generación de 1000 códigos OTP asegurando alta entropía y ausencia de secuencias triviales.
     */
    public function test_generar_1000_otps_sin_patrones_triviales(): void
    {
        for ($i = 0; $i < 1000; $i++) {
            $otp = $this->authService->generarCodigoOtp();

            // 1. Longitud exacta de 6 caracteres
            $this->assertSame(6, strlen($otp), "El OTP {$otp} debe tener 6 dígitos.");

            // 2. Solo dígitos numéricos
            $this->assertMatchesRegularExpression('/^\d{6}$/', $otp, "El OTP {$otp} debe ser numérico.");

            // 3. Rango 100000 a 999999 (sin ceros iniciales como número)
            $this->assertGreaterThanOrEqual(100000, (int) $otp, "El OTP {$otp} debe ser >= 100000.");
            $this->assertLessThanOrEqual(999999, (int) $otp, "El OTP {$otp} debe ser <= 999999.");

            // 4. No debe contener 3 o más dígitos idénticos consecutivos (ej: 111170, 222456, 999012)
            $this->assertDoesNotMatchRegularExpression(
                '/(.)\1{2,}/',
                $otp,
                "El OTP {$otp} contiene 3 o más dígitos idénticos consecutivos."
            );

            // 5. No debe contener secuencias crecientes o decrecientes de 4 o más dígitos (ej: 1234, 6543)
            $this->assertFalse(
                $this->authService->esSecuenciaConsecutiva($otp, 4),
                "El OTP {$otp} contiene una secuencia consecutiva de 4+ dígitos."
            );
        }
    }
}
