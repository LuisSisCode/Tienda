<?php

namespace Tests\Feature\Notifications;

use Tests\TestCase;
use App\Mail\LoginOtpMail;
use App\Mail\PasswordResetOtpMail;
use App\Mail\VerificarCorreoMail;
use App\Mail\NotificacionSistemaMail;
use Illuminate\Support\Carbon;

class EmailFormatAndThreadingTest extends TestCase
{
    /**
     * Verifica que dos correos de LoginOtpMail emitidos en momentos distintos generen Subjects diferentes (anti-threading).
     */
    public function test_login_otp_emails_generate_unique_subjects_and_render_blade(): void
    {
        $mail1 = new LoginOtpMail('123456', 'Carlos', '127.0.0.1', '25/08/2026 12:00:01');
        $mail2 = new LoginOtpMail('654321', 'Carlos', '127.0.0.1', '25/08/2026 12:00:02');

        $mail1->build();
        $mail2->build();

        $this->assertNotEquals($mail1->subject, $mail2->subject);
        $this->assertStringContainsString('American Gianna', $mail1->subject);
        $this->assertStringContainsString('12:00:01', $mail1->subject);
        $this->assertStringContainsString('12:00:02', $mail2->subject);

        $html1 = $mail1->render();
        $this->assertStringContainsString('American Gianna', $html1);
        $this->assertStringContainsString('123456', $html1);
        $this->assertStringContainsString('Autenticación de Dos Factores', $html1);

        // Verificar que no se setean cabeceras manuales In-Reply-To ni References
        $this->assertEmpty($mail1->callbacks);
    }

    /**
     * Verifica que dos correos de PasswordResetOtpMail generen Subjects únicos y usen Blade.
     */
    public function test_password_reset_emails_generate_unique_subjects(): void
    {
        $mail1 = new PasswordResetOtpMail('112233', 'Mariana', '192.168.1.50', '25/08/2026 14:15:00');
        $mail2 = new PasswordResetOtpMail('445566', 'Mariana', '192.168.1.50', '25/08/2026 14:16:00');

        $mail1->build();
        $mail2->build();

        $this->assertNotEquals($mail1->subject, $mail2->subject);
        $this->assertStringContainsString('Recuperación de Contraseña', $mail1->subject);

        $html1 = $mail1->render();
        $this->assertStringContainsString('112233', $html1);
        $this->assertStringContainsString('Restablecimiento de Contraseña', $html1);
    }

    /**
     * Verifica que VerificarCorreoMail y NotificacionSistemaMail generen Subjects únicos y usen Blade.
     */
    public function test_verificar_correo_and_notificacion_sistema_generate_unique_subjects(): void
    {
        $mailVerif1 = new VerificarCorreoMail('789012', 'Pedro', '25/08/2026 09:00:00');
        $mailVerif2 = new VerificarCorreoMail('789012', 'Pedro', '25/08/2026 09:01:00');

        $mailVerif1->build();
        $mailVerif2->build();

        $this->assertNotEquals($mailVerif1->subject, $mailVerif2->subject);
        $this->assertStringContainsString('Verificación de Cuenta', $mailVerif1->subject);

        $notif1 = new NotificacionSistemaMail(
            titulo: 'Nueva venta registrada',
            mensaje: 'Se ha registrado una nueva venta en caja principal.',
            tipoEvento: 'Venta',
            referenciaId: '4821',
            timestamp: '25/08/2026 14:32:00'
        );

        $notif2 = new NotificacionSistemaMail(
            titulo: 'Nueva venta registrada',
            mensaje: 'Se ha registrado una nueva venta en caja principal.',
            tipoEvento: 'Venta',
            referenciaId: '4822',
            timestamp: '25/08/2026 14:35:00'
        );

        $notif1->build();
        $notif2->build();

        $this->assertNotEquals($notif1->subject, $notif2->subject);
        $this->assertStringContainsString('Venta #4821', $notif1->subject);
        $this->assertStringContainsString('Venta #4822', $notif2->subject);

        $htmlNotif = $notif1->render();
        $this->assertStringContainsString('Nueva venta registrada', $htmlNotif);
        $this->assertStringContainsString('American Gianna', $htmlNotif);
    }
}
