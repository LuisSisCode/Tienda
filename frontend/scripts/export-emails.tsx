import React from 'react';
import { render } from '@react-email/render';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LoginOtpEmail } from '../emails/LoginOtpEmail';
import { PasswordResetOtpEmail } from '../emails/PasswordResetOtpEmail';
import { VerificarCorreoEmail } from '../emails/VerificarCorreoEmail';
import { NotificacionSistemaEmail } from '../emails/NotificacionSistemaEmail';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const templates = [
  {
    name: 'login-otp',
    element: React.createElement(LoginOtpEmail, {}),
  },
  {
    name: 'password-reset-otp',
    element: React.createElement(PasswordResetOtpEmail, {}),
  },
  {
    name: 'verificar-correo',
    element: React.createElement(VerificarCorreoEmail, {}),
  },
  {
    name: 'notificacion-sistema',
    element: React.createElement(NotificacionSistemaEmail, {}),
  },
];

async function exportEmails() {
  const backendTargetDir = path.resolve(__dirname, '../../backend/resources/mail-compiled');
  const frontendTargetDir = path.resolve(__dirname, '../dist/emails');

  fs.mkdirSync(backendTargetDir, { recursive: true });
  fs.mkdirSync(frontendTargetDir, { recursive: true });

  console.log('🚀 Compilando plantillas de React Email a HTML estático...');

  for (const { name, element } of templates) {
    const html = await render(element, {
      pretty: true,
    });

    const backendFilePath = path.join(backendTargetDir, `${name}.html`);
    const frontendFilePath = path.join(frontendTargetDir, `${name}.html`);

    fs.writeFileSync(backendFilePath, html, 'utf-8');
    fs.writeFileSync(frontendFilePath, html, 'utf-8');

    console.log(`  ✓ ${name}.html -> ${backendFilePath}`);
  }

  console.log('✨ ¡Todas las plantillas fueron compiladas exitosamente en backend/resources/mail-compiled/!');
}

exportEmails().catch((err) => {
  console.error('❌ Error al compilar plantillas de correo:', err);
  process.exit(1);
});
