import React from 'react';
import { Section, Text, Heading, Button } from '@react-email/components';
import { EmailLayout } from './components/EmailLayout';

export interface NotificacionSistemaEmailProps {
  titulo?: string;
  subtitulo?: string;
  nombreUsuario?: string;
  mensaje?: string;
  urlAccion?: string;
  textoAccion?: string;
  fechaHora?: string;
}

export const NotificacionSistemaEmail: React.FC<NotificacionSistemaEmailProps> = ({
  titulo = '{{TITULO}}',
  subtitulo = '{{SUBTITULO}}',
  nombreUsuario = '{{NOMBRE_USUARIO}}',
  mensaje = '{{MENSAJE}}',
  urlAccion = '{{URL_ACCION}}',
  textoAccion = '{{TEXTO_ACCION}}',
  fechaHora = '{{FECHA_HORA}}',
}) => {
  return (
    <EmailLayout
      previewText="Notificación - American Gianna"
      subtitle={subtitulo}
    >
      <Heading style={cardTitleStyle}>{titulo}</Heading>
      <Text style={greetingStyle}>Hola, {nombreUsuario}</Text>
      <Text style={descriptionStyle}>{mensaje}</Text>

      {/* Placeholder para bloque dinámico de detalles */}
      {'{{DETALLES_BLOCK}}'}

      {/* Placeholder para bloque dinámico de acción */}
      {'{{ACCION_BLOCK}}'}

      <Section style={securityNoticeStyle}>
        <Text style={securityNoticeTextStyle}>
          <strong>Detalle del evento:</strong> Generado automáticamente el {fechaHora}.
        </Text>
      </Section>
    </EmailLayout>
  );
};

const cardTitleStyle: React.CSSProperties = {
  color: '#111827',
  fontSize: '18px',
  fontWeight: 800,
  margin: '0 0 16px',
};

const greetingStyle: React.CSSProperties = {
  color: '#1f2937',
  fontSize: '16px',
  fontWeight: 700,
  margin: '0 0 12px',
};

const descriptionStyle: React.CSSProperties = {
  color: '#4b5563',
  fontSize: '13px',
  lineHeight: 1.6,
  margin: '0 0 20px',
};

const securityNoticeStyle: React.CSSProperties = {
  backgroundColor: '#f9fafb',
  borderLeft: '3px solid #E31E24',
  borderRadius: '0 8px 8px 0',
  margin: '24px 0 0',
  padding: '12px 16px',
};

const securityNoticeTextStyle: React.CSSProperties = {
  color: '#6b7280',
  fontSize: '12px',
  lineHeight: 1.5,
  margin: 0,
};

export default NotificacionSistemaEmail;
