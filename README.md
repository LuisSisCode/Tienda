# American Gianna — Pipeline de Correos Electrónicos (React Email)

Este proyecto utiliza **React Email** en el frontend (`frontend/emails/`) para el diseño y tipado de todas las plantillas de correo, compilándolas a HTML estático desacoplado en el backend (`backend/resources/mail-compiled/`).

---

## 📧 Plantillas Disponibles

| Componente TSX (Frontend) | HTML Compilado (Backend) | Mailable Laravel | Propósito |
| :--- | :--- | :--- | :--- |
| `frontend/emails/LoginOtpEmail.tsx` | `backend/resources/mail-compiled/login-otp.html` | `App\Mail\LoginOtpMail` | 2FA inicio de sesión (OTP) |
| `frontend/emails/PasswordResetOtpEmail.tsx` | `backend/resources/mail-compiled/password-reset-otp.html` | `App\Mail\PasswordResetOtpMail` | Restablecimiento de contraseña |
| `frontend/emails/VerificarCorreoEmail.tsx` | `backend/resources/mail-compiled/verificar-correo.html` | `App\Mail\VerificarCorreoMail` | Verificación de cuenta |
| `frontend/emails/NotificacionSistemaEmail.tsx` | `backend/resources/mail-compiled/notificacion-sistema.html` | `App\Mail\NotificacionSistemaMail` | Notificaciones operativas y alertas |

---

## 🛠️ Compilación de Correos en Desarrollo y CI/CD

Cuando se modifique o cree un componente TSX de correo en `frontend/emails/`, se debe compilar el HTML estático antes de desplegar:

```bash
cd frontend
npm run build:emails
```

### Paso en el Pipeline de Despliegue (CI/CD):
1. `cd frontend && npm install`
2. `npm run build:emails` (Genera los archivos HTML en `backend/resources/mail-compiled/`)
3. `npm run build` (Compila la SPA de React)
4. Despliegue de artefactos backend y frontend.
