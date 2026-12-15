import http from '../http/client';

/**
 * @module authService
 * @description Servicio de Autenticación — American Gianna Admin (Sanctum SPA)
 *
 * Endpoints:
 *   GET   /sanctum/csrf-cookie            → Inicializar cookie CSRF (Sanctum SPA)
 *   POST  /auth/login                     → Inicio de sesión con credenciales
 *   POST  /auth/google-login              → Inicio de sesión con Google OAuth2
 *   POST  /auth/verify-email              → Verificación de correo (código 6 dígitos)
 *   POST  /auth/resend-verification-email → Reenviar código de activación de correo
 *   POST  /auth/forgot-password           → Solicitar código de recuperación de contraseña
 *   POST  /auth/reset-password            → Restablecer contraseña con código OTP
 *   POST  /auth/logout                    → Cerrar sesión (destruir sesión y cookie)
 *   GET   /auth/me                        → Obtener usuario autenticado vía cookie HttpOnly
 *   POST  /auth/change-password           → Cambiar contraseña temporal (primer acceso)
 *   POST  /auth/mfa/verify                → Verificar OTP recibido por correo y crear sesión
 *   POST  /auth/mfa/resend-otp            → Reenviar código OTP de login por correo
 */
const authService = {
  /**
   * Inicializa la cookie CSRF requerida por Laravel Sanctum SPA.
   */
  getCsrfCookie: () =>
    http.get('/sanctum/csrf-cookie', { baseURL: '' }),

  /**
   * Inicia sesión con correo y contraseña.
   */
  login: (correo, contrasena) =>
    http.post('/auth/login', { correo, contrasena }),

  /**
   * Inicia sesión con un token de Google OAuth2.
   */
  loginWithGoogle: (id_token) =>
    http.post('/auth/google-login', { id_token }),

  /**
   * Verifica el correo electrónico con un código de 6 dígitos.
   */
  verifyEmail: (correo, codigo) =>
    http.post('/auth/verify-email', { correo, codigo }),

  /**
   * Reenvía el código de verificación para activación de cuenta.
   */
  resendVerificationEmail: (correo) =>
    http.post('/auth/resend-verification-email', { correo }),

  /**
   * Solicita el envío de un código OTP de 6 dígitos para recuperar contraseña olvidada.
   */
  forgotPassword: (correo) =>
    http.post('/auth/forgot-password', { correo }),

  /**
   * Restablece la contraseña utilizando el código OTP recibido por correo.
   */
  resetPasswordWithOtp: (correo, codigo, nueva_contrasena) =>
    http.post('/auth/reset-password', { correo, codigo, nueva_contrasena }),

  /**
   * Restablece la contraseña de administrador usando la Clave Maestra de Emergencia.
   */
  recoverWithMasterKey: (correo, clave_maestra, nueva_contrasena) =>
    http.post('/auth/recover-master-key', { correo, clave_maestra, nueva_contrasena }),

  /**
   * Cierra la sesión, invalida la sesión en servidor y expira la cookie HttpOnly.
   */
  logout: () =>
    http.post('/auth/logout'),

  /**
   * Retorna los datos del usuario autenticado actualmente mediante cookie HttpOnly.
   */
  me: () =>
    http.get('/auth/me'),

  /**
   * Cambia la contraseña (primer acceso forzado o cambio voluntario desde perfil).
   */
  changePassword: (nueva_contrasena, contrasena_actual = null) =>
    http.post('/auth/change-password', {
      nueva_contrasena,
      ...(contrasena_actual ? { contrasena_actual } : {}),
    }),

  /** Grupo MFA — Autenticación de Doble Factor por Correo Electrónico */
  mfa: {
    /**
     * Verifica el código OTP de 6 dígitos y emite la cookie de sesión definitiva.
     */
    verify: (otp_code) =>
      http.post('/auth/mfa/verify', { otp_code }),

    /**
     * Reenvía un nuevo código OTP de seguridad al correo del usuario.
     */
    resendOtp: () =>
      http.post('/auth/mfa/resend-otp'),

    /** Compatibilidad legacy */
    getRegisterData: () =>
      http.get('/auth/mfa/register'),
    confirmRegistration: (otp_code) =>
      http.post('/auth/mfa/confirm', { otp_code }),
  },

  /** Grupo Dispositivos de Confianza (Trusted Devices) */
  dispositivosConfiables: {
    /**
     * Lista los dispositivos de confianza activos del usuario autenticado.
     */
    list: () =>
      http.get('/perfil/dispositivos-confiables'),

    /**
     * Revoca un dispositivo de confianza perteneciente al usuario.
     */
    revoke: (id) =>
      http.delete(`/perfil/dispositivos-confiables/${id}`),
  },
};

export default authService;
