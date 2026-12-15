<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Mail\LoginOtpMail;
use App\Mail\PasswordResetOtpMail;

class MailTemplateMemoryCacheTest extends TestCase
{
    /**
     * Verifica que file_get_contents() se invoque exactamente una sola vez por plantilla
     * durante múltiples envíos dentro del mismo ciclo de vida de ejecución.
     */
    public function test_compiled_mail_template_reads_disk_only_once_per_template(): void
    {
        // 1. Resetear la caché en memoria y el contador de I/O de disco
        LoginOtpMail::clearTemplateMemoryCache();
        $this->assertEquals(0, LoginOtpMail::getDiskReadCount());

        // 2. Primera instanciación de LoginOtpMail -> Debe leer del disco (I/O = 1)
        $mail1 = new LoginOtpMail('111222', 'Usuario Uno', '127.0.0.1', '25/08/2026 10:00:00');
        $mail1->build();
        $html1 = $mail1->render();

        $this->assertEquals(1, LoginOtpMail::getDiskReadCount(), 'La primera llamada debe leer el archivo desde el disco.');
        $this->assertStringContainsString('111222', $html1);

        // 3. Segunda y tercera instanciación de LoginOtpMail -> DEBEN servir desde memoria (I/O se mantiene en 1)
        $mail2 = new LoginOtpMail('333444', 'Usuario Dos', '192.168.1.1', '25/08/2026 10:05:00');
        $mail2->build();
        $html2 = $mail2->render();

        $mail3 = new LoginOtpMail('555666', 'Usuario Tres', '10.0.0.1', '25/08/2026 10:10:00');
        $mail3->build();
        $html3 = $mail3->render();

        $this->assertEquals(1, LoginOtpMail::getDiskReadCount(), 'Instanciaciones subsiguientes no deben volver a leer del disco.');
        $this->assertStringContainsString('333444', $html2);
        $this->assertStringContainsString('555666', $html3);

        // 4. Instanciación de una plantilla DISTINTA (PasswordResetOtpMail) -> Debe leer su archivo una sola vez
        PasswordResetOtpMail::clearTemplateMemoryCache();
        $this->assertEquals(0, PasswordResetOtpMail::getDiskReadCount());

        $mailReset1 = new PasswordResetOtpMail('777888', 'Usuario Reset', '127.0.0.1', '25/08/2026 10:15:00');
        $mailReset1->build();
        $htmlReset1 = $mailReset1->render();

        $this->assertEquals(1, PasswordResetOtpMail::getDiskReadCount(), 'La primera llamada a PasswordResetOtpMail debe leer el archivo una vez.');
        $this->assertStringContainsString('777888', $htmlReset1);

        // 5. Segunda instanciación de PasswordResetOtpMail -> DEBE mantenerse en 1
        $mailReset2 = new PasswordResetOtpMail('999000', 'Usuario Reset 2', '127.0.0.1', '25/08/2026 10:20:00');
        $mailReset2->build();
        $htmlReset2 = $mailReset2->render();

        $this->assertEquals(1, PasswordResetOtpMail::getDiskReadCount(), 'La segunda llamada a PasswordResetOtpMail debe servirse desde memoria.');
        $this->assertStringContainsString('999000', $htmlReset2);
    }
}
