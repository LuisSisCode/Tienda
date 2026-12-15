import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/admin';

const instance = axios.create({
  baseURL,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

/**
 * Token temporal efímero en memoria.
 * Utilizado ÚNICAMENTE durante los pasos intermedios de desafío (MFA OTP, Cambio de Contraseña obligatorio).
 * NUNCA se persiste en localStorage/sessionStorage para garantizar inmunidad total contra robo vía XSS.
 * La sesión definitiva del usuario se autentica exclusivamente mediante Cookies HttpOnly + SameSite.
 */
let inMemoryTempToken = null;

/**
 * Interceptor de REQUEST
 * Si hay un token de desafío temporal en memoria, lo adjunta en el header Authorization.
 * Las sesiones autenticadas regulares viajan automáticamente por Cookie HttpOnly.
 */
instance.interceptors.request.use(
  (config) => {
    if (inMemoryTempToken) {
      config.headers.Authorization = `Bearer ${inMemoryTempToken}`;
    }

    // Si la petición envía FormData (archivos/imágenes), eliminamos Content-Type
    // para que Axios y el navegador generen multipart/form-data con el boundary correcto.
    if (config.data instanceof FormData) {
      if (typeof config.headers?.delete === 'function') {
        config.headers.delete('Content-Type');
        config.headers.delete('content-type');
      } else if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

let isRedirectingToLogin = false;

/**
 * Interceptor de RESPONSE
 * En 401: limpiar sesión en memoria, guardar aviso y returnUrl, y redirigir inmediatamente a login.
 */
instance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const path = window.location.pathname;
      const isAuthFlow = path.includes('/auth/') || path.includes('/login');

      // Solo forzar redirección en rutas operativas protegidas del panel (/admin/...)
      // y NO durante el flujo de autenticación pública o verificación (/admin/auth/...)
      if (path.startsWith('/admin') && !isAuthFlow) {
        if (!isRedirectingToLogin) {
          isRedirectingToLogin = true;
          console.warn('Sesión expirada o no autorizada. Redirigiendo al login...');
          inMemoryTempToken = null;

          try {
            sessionStorage.setItem(
              'gianna_auth_notice',
              'Tu sesión ha expirado por inactividad. Por favor, inicia sesión nuevamente para continuar.'
            );
            if (path !== '/admin/login' && path !== '/admin') {
              sessionStorage.setItem('gianna_return_url', path + window.location.search);
            }
          } catch (e) {
            // Silencioso en caso de restricciones de storage
          }

          window.location.href = '/admin/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

/**
 * Helpers para gestionar el token temporal desde el AuthContext (encapsulado en módulo privado)
 */
export const setTempTokenHeader = (token) => {
  inMemoryTempToken = token;
};

export const clearTempTokenHeader = () => {
  inMemoryTempToken = null;
};

export default instance;
