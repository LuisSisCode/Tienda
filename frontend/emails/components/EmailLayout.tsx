import React from 'react';
import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Text,
  Heading,
  Preview,
} from '@react-email/components';

interface EmailLayoutProps {
  previewText?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const EmailLayout: React.FC<EmailLayoutProps> = ({
  previewText = 'American Gianna - Notificación de Seguridad',
  subtitle = 'Sistema de Gestión & Boutique',
  children,
}) => {
  return (
    <Html lang="es">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>
      <Preview>{previewText}</Preview>
      <Body style={mainStyle}>
        <Container style={wrapperStyle}>
          {/* Header con gradiente institucional */}
          <Section style={headerStyle}>
            <Heading style={headerTitleStyle}>AMERICAN GIANNA</Heading>
            <Text style={headerSubtitleStyle}>{subtitle}</Text>
          </Section>

          {/* Contenido principal */}
          <Section style={contentStyle}>
            {children}
          </Section>

          {/* Footer oficial */}
          <Section style={footerStyle}>
            <Text style={footerTextStyle}>
              Este es un correo automático generado por American Gianna ERP.<br />
              Por favor, no respondas directamente a este mensaje.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

const mainStyle: React.CSSProperties = {
  backgroundColor: '#f4f5f7',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  margin: 0,
  padding: '24px 12px',
};

const wrapperStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e5e7eb',
  borderRadius: '16px',
  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.05)',
  margin: '0 auto',
  maxWidth: '560px',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  background: 'linear-gradient(135deg, #E31E24 0%, #B80D17 100%)',
  backgroundColor: '#E31E24',
  color: '#ffffff',
  padding: '28px 32px',
  textAlign: 'center',
};

const headerTitleStyle: React.CSSProperties = {
  color: '#ffffff',
  fontSize: '22px',
  fontWeight: 800,
  letterSpacing: '0.05em',
  margin: 0,
  textTransform: 'uppercase',
};

const headerSubtitleStyle: React.CSSProperties = {
  color: 'rgba(255, 255, 255, 0.85)',
  fontSize: '11px',
  fontWeight: 500,
  letterSpacing: '0.08em',
  margin: '4px 0 0',
  textTransform: 'uppercase',
};

const contentStyle: React.CSSProperties = {
  padding: '32px',
};

const footerStyle: React.CSSProperties = {
  backgroundColor: '#fafafa',
  borderTop: '1px solid #f3f4f6',
  padding: '20px 32px',
  textAlign: 'center',
};

const footerTextStyle: React.CSSProperties = {
  color: '#9ca3af',
  fontSize: '11px',
  lineHeight: 1.5,
  margin: 0,
};

export default EmailLayout;
