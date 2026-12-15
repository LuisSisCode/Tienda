<?php

namespace App\Mail;

use App\Mail\Concerns\RendersCompiledMailTemplate;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class VerificarCorreoMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels, RendersCompiledMailTemplate;

    public string $timestamp;

    /**
     * Create a new message instance.
     */
    public function __construct(
        public string $codigo,
        public string $nombreUsuario = 'Usuario',
        ?string $timestamp = null
    ) {
        $this->timestamp = $timestamp ?? now()->format('d/m/Y H:i:s');
    }

    /**
     * Build the message.
     */
    public function build(): self
    {
        $html = $this->renderCompiledTemplate('verificar-correo', [
            '{{NOMBRE_USUARIO}}' => e($this->nombreUsuario),
            '{{CODIGO}}'         => e($this->codigo),
            '{{FECHA_HORA}}'     => e($this->timestamp),
        ]);

        return $this->subject("American Gianna - Verificación de Cuenta - {$this->timestamp}")
            ->html($html);
    }
}
