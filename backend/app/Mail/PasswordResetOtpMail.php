<?php

namespace App\Mail;

use App\Mail\Concerns\RendersCompiledMailTemplate;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class PasswordResetOtpMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels, RendersCompiledMailTemplate;

    public string $timestamp;

    /**
     * Create a new message instance.
     */
    public function __construct(
        public string $codigo,
        public string $nombreUsuario = 'Usuario',
        public ?string $ip = null,
        ?string $timestamp = null
    ) {
        $this->timestamp = $timestamp ?? now()->format('d/m/Y H:i:s');
    }

    /**
     * Build the message.
     */
    public function build(): self
    {
        $ipBlock = $this->ip ? "<p style=\"font-size: 11px; color: #888888; margin-top: 16px;\">Solicitud originada desde la dirección IP: <strong>" . e($this->ip) . "</strong></p>" : '';

        $html = $this->renderCompiledTemplate('password-reset-otp', [
            '{{NOMBRE_USUARIO}}' => e($this->nombreUsuario),
            '{{CODIGO}}'         => e($this->codigo),
            '{{IP_BLOCK}}'       => $ipBlock,
            '{{FECHA_HORA}}'     => e($this->timestamp),
        ]);

        return $this->subject("American Gianna - Recuperación de Contraseña - {$this->timestamp}")
            ->html($html);
    }
}
