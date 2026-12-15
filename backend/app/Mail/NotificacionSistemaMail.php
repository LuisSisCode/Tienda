<?php

namespace App\Mail;

use App\Mail\Concerns\RendersCompiledMailTemplate;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class NotificacionSistemaMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels, RendersCompiledMailTemplate;

    public string $timestamp;

    /**
     * Create a new message instance.
     */
    public function __construct(
        public string $titulo,
        public string $mensaje,
        public ?string $tipoEvento = null,
        public ?string $referenciaId = null,
        public ?string $nombreUsuario = null,
        public ?array $detalles = null,
        public ?string $urlAccion = null,
        public ?string $textoAccion = null,
        ?string $timestamp = null
    ) {
        $this->timestamp = $timestamp ?? now()->format('d/m/Y H:i:s');
    }

    /**
     * Build the message.
     */
    public function build(): self
    {
        $prefix = $this->tipoEvento ? "{$this->tipoEvento}" : $this->titulo;
        if ($this->referenciaId) {
            $prefix .= " #{$this->referenciaId}";
        }

        $subject = "American Gianna - {$prefix} - {$this->timestamp}";

        $detallesBlock = '';
        if (!empty($this->detalles) && is_array($this->detalles)) {
            $rows = '';
            foreach ($this->detalles as $clave => $valor) {
                $valStr = is_array($valor) ? json_encode($valor) : $valor;
                $rows .= "<tr style=\"border-bottom: 1px solid #f3f4f6;\"><td style=\"padding: 8px 0; font-weight: 600; color: #4b5563; width: 40%;\">" . e($clave) . "</td><td style=\"padding: 8px 0; color: #111827; font-weight: 500;\">" . e($valStr) . "</td></tr>";
            }
            $detallesBlock = "<div style=\"background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px 20px; margin: 20px 0;\"><table style=\"width: 100%; border-collapse: collapse; font-size: 13px;\">{$rows}</table></div>";
        }

        $accionBlock = '';
        if (!empty($this->urlAccion) && !empty($this->textoAccion)) {
            $accionBlock = "<div style=\"text-align: center; margin: 24px 0;\"><a href=\"" . e($this->urlAccion) . "\" style=\"display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #E31E24 0%, #B80D17 100%); color: #ffffff !important; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 13px;\" target=\"_blank\">" . e($this->textoAccion) . "</a></div>";
        }

        $html = $this->renderCompiledTemplate('notificacion-sistema', [
            '{{TITULO}}'         => e($this->titulo),
            '{{SUBTITULO}}'      => e($this->tipoEvento ?? 'Alerta Operativa'),
            '{{NOMBRE_USUARIO}}' => e($this->nombreUsuario ?? 'Equipo American Gianna'),
            '{{MENSAJE}}'        => e($this->mensaje),
            '{{DETALLES_BLOCK}}' => $detallesBlock,
            '{{ACCION_BLOCK}}'   => $accionBlock,
            '{{FECHA_HORA}}'     => e($this->timestamp),
        ]);

        return $this->subject($subject)->html($html);
    }
}
