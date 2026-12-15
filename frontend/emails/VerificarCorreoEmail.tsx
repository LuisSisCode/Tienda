import React from 'react';
import { Section, Text } from '@react-email/components';
import { EmailLayout } from './components/EmailLayout';

export interface VerificarCorreoEmailProps {
  nombreUsuario?: string;
  codigo?: string;
  fechaHora?: string;
}

export const VerificarCorreoEmail: React.FC<VerificarCorreoEmailProps> = ({
  nombreUsuario = '{{NOMBRE_USUARIO}}',
  codigo = '{{CODIGO}}',
  fechaHora = '{{FECHA_HORA}}',
}) => {
  return (
    <EmailLayout
      previewText="Verifica tu correo electrónico - American Gianna"
      subtitle="Activación de Cuenta & Verificación"
    >
      <Text style={greetingStyle}>Hola, {nombreUsuario}</Text>
      <Text style={descriptionStyle}>
        Tu correo electrónico ha sido registrado en el sistema de gestión de American Gianna. Para activar tu cuenta y proceder al inicio de sesión, utiliza el siguiente código de activación:
      </Text>

      <Section style={codeContainerStyle}>
        <Text style={codeLabelStyle}>Código de Activación</Text>
        <Text style={codeStyle}>{codigo}</Text>
        <Text style={badgeTimerStyle}>⏱ Utiliza este código para verificar tu correo</Text>
      </Section>

      <Section style={securityNoticeStyle}>
        <Text style={securityNoticeTextStyle}>
          <strong>Información importante:</strong> Si no reconoces este registro o no solicitaste una cuenta en American Gianna, puedes ignorar este mensaje de forma segura.
        </Text>
      </Section>
    </EmailLayout>
  );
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
  margin: '0 0 24px',
};

const codeContainerStyle: React.CSSProperties = {
  backgroundColor: '#fef2f2',
  border: '1.5px dashed #f87171',
  borderRadius: '12px',
  margin: '28px 0',
  padding: '20px',
  textAlign: 'center',
};

const codeLabelStyle: React.CSSProperties = {
  color: '#991b1b',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.1em',
  margin: '0 0 8px',
  textTransform: 'uppercase',
};

const codeStyle: React.CSSProperties = {
  color: '#E31E24',
  fontFamily: "'Courier New', Courier, monospace",
  fontSize: '36px',
  fontWeight: 800,
  letterSpacing: '10px',
  margin: 0,
};

const badgeTimerStyle: React.CSSProperties = {
  color: '#b91c1c',
  fontSize: '11px',
  fontWeight: 600,
  margin: '10px 0 0',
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

export default VerificarCorreoEmail;
