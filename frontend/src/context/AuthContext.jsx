import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import api from '../services/http/api';
import { setTempTokenHeader, clearTempTokenHeader } from '../services/http/client';

const defaultAuthValue = {
  user: null,
  loading: true,
  authStep: 'login',
  tempToken: null,
  maskedEmail: '',
  isAuthenticated: false,
  login: async () => ({ success: false }),
  loginWithGoogle: async () => ({ success: false }),
  logout: async () => {},
  changePassword: async () => ({ success: false }),
  verifyMfa: async () => ({ success: false }),
  resendLoginOtp: async () => ({ success: false }),
  verifyEmail: async () => ({ success: false }),
  resendVerificationEmail: async () => ({ success: false }),
  setAuthStep: () => {},
};

const AuthContext = createContext(defaultAuthValue);

/**
 * AuthProvider — Maneja el estado completo de autenticación con Cookies HttpOnly + SameSite (Sanctum SPA).
 *
 * Flujos del backend:
 *  1. Sesión activa              → authStep: 'authenticated' (Validada automáticamente por Cookie HttpOnly)
 *  2. Cambiar contraseña         → authStep: 'change_password' (Token efímero en memoria)
 *  3. Desafío OTP por Correo     → authStep: 'mfa_verify'      (Token efímero en memoria)
 *  4. Verificar Correo (Registro)→ authStep: 'verify_email'    (needs_email_verification: true)
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser]               = useState(null);
  const [loading, setLoading]         = useState(true);
  const [authStep, setAuthStep]       = useState('login'); // 'login' | 'change_password' | 'mfa_verify' | 'verify_email' | 'authenticated'
  const [tempToken, setTempToken]     = useState(null);    // Token temporal efímero para pasos intermedios (MFA / clave)
  const [maskedEmail, setMaskedEmail] = useState('');      // Correo enmascarado para mostrar en pantallas OTP

  // ─── Comprobar sesión guardada vía Cookie HttpOnly al montar ────────────
  useEffect(() => {
    const checkAuth = async () => {
      const isAdminRoute = window.location.pathname.startsWith('/admin');
      const hasRecentSession = Boolean(localStorage.getItem('gianna_last_activity'));

      // Si se navega la web pública y no hay indicador de sesión previa, omitir petición a /auth/me
      if (!isAdminRoute && !hasRecentSession) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.auth.me();
        if (response.data.success) {
          const usuario = response.data.usuario;
          setUser(_buildUserObj(usuario));
          setAuthStep('authenticated');
        } else {
          _clearSession();
        }
      } catch (error) {
        if (error.response?.data?.error === 'MFA_CHALLENGE_REQUIRED') {
          // El usuario está en medio de un desafío 2FA activo; mantener estado sin destruir cookies
          setAuthStep('mfa_verify');
        } else {
          _clearSession();
        }
      } finally {
        setLoading(false);
      }
    };
    checkAuth();
  }, []);

  // ─── Helpers privados ────────────────────────────────────────────────────
  const _buildUserObj = (usuario) => {
    if (!usuario) return null;
    const roles = usuario.roles || [];
    const isAdmin = roles.some(r => {
      const roleName = typeof r === 'string' ? r : (r?.nombre || '');
      return roleName.toLowerCase() === 'administrador';
    });

    const permisosArr = usuario.permisos || [];
    const permissions = {};
    const modulosList = [
      'Inventario', 'Ventas', 'Alquileres', 'Cajas', 'Finanzas', 
      'Reportes', 'Configuracion', 'Compras', 'Auditoria', 
      'Clientes', 'Dashboard', 'Usuarios', 'RolesPermisos'
    ];

    if (isAdmin) {
      modulosList.forEach(mod => {
        permissions[mod] = {
          puede_ver: true,
          puede_crear: true,
          puede_editar: true,
          puede_eliminar: true,
          puede_revertir: true,
        };
      });
    }

    permisosArr.forEach(p => {
      if (p.modulo) {
        const permData = {
          puede_ver: isAdmin || Boolean(p.puede_ver),
          puede_crear: isAdmin || Boolean(p.puede_crear),
          puede_editar: isAdmin || Boolean(p.puede_editar),
          puede_eliminar: isAdmin || Boolean(p.puede_eliminar),
          puede_revertir: isAdmin || Boolean(p.puede_revertir),
        };
        permissions[p.modulo] = permData;
        const normalized = p.modulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        permissions[normalized] = permData;
      }
    });

    const hasPermission = (moduloNombre, permiso = 'puede_ver') => {
      if (isAdmin) return true;
      if (permissions[moduloNombre] && permissions[moduloNombre][permiso] !== undefined) {
        return Boolean(permissions[moduloNombre][permiso]);
      }
      const normMod = String(moduloNombre).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const permObj = permisosArr.find(p => {
        const pNorm = String(p.modulo || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        return pNorm === normMod;
      });
      return permObj ? Boolean(permObj[permiso]) : false;
    };

    return {
      ...usuario,
      is_admin: isAdmin,
      permissions,
      nombre_completo: usuario
        ? `${usuario.nombre || ''} ${usuario.apellidos || ''}`.trim() || 'Gianna Moda'
        : 'Gianna Moda',
      hasPermission,
    };
  };

  const _clearSession = () => {
    clearTempTokenHeader();
    localStorage.removeItem('gianna_last_activity');
    setUser(null);
    setTempToken(null);
    setMaskedEmail('');
    setAuthStep('login');
  };

  const _saveTempToken = (token) => {
    setTempToken(token);
    setTempTokenHeader(token);
  };

  // ─── Login ───────────────────────────────────────────────────────────────
  const login = async (correo, contrasena) => {
    try {
      // 1. Inicializar cookie CSRF de Sanctum antes del login
      try {
        await api.auth.getCsrfCookie();
      } catch {
        // En caso de que ya exista o sea llamada local
      }

      const response = await api.auth.login(correo, contrasena);
      const data = response.data;

      if (!data.success) {
        return { success: false, message: data.message || 'Credenciales incorrectas.' };
      }

      // Flujo 2: Primer acceso — cambio de contraseña obligatorio (token temporal en memoria)
      if (data.password_changed === false) {
        _saveTempToken(data.access_token);
        setAuthStep('change_password');
        return { success: true, step: 'change_password', message: data.message };
      }

      // Flujo 3: Desafío de Doble Factor por Correo Electrónico (Email OTP)
      if (data.mfa_required) {
        _saveTempToken(data.mfa_challenge_token);
        setMaskedEmail(data.correo_enmascarado || '');
        setAuthStep('mfa_verify');
        return {
          success: true,
          step: 'mfa_verify',
          maskedEmail: data.correo_enmascarado,
          retry_after_seconds: data.retry_after_seconds,
          message: data.message,
        };
      }

      // Flujo 1: Login directo sin 2FA (por compatibilidad)
      _finalizeSession(data.access_token, data.usuario);
      return { success: true, step: 'authenticated' };

    } catch (error) {
      let message = error.response?.data?.message || 'Error al conectar con el servidor.';
      if (error.response?.status === 429 || message.toLowerCase().includes('too many attempts')) {
        message = 'Demasiados intentos fallidos. Por motivos de seguridad, por favor espera 1 minuto antes de volver a intentarlo.';
      }
      return { success: false, message };
    }
  };

  // ─── Login con Google OAuth2 ─────────────────────────────────────────────
  const loginWithGoogle = async (id_token) => {
    try {
      try {
        await api.auth.getCsrfCookie();
      } catch {
        // En caso de que ya exista
      }

      const response = await api.auth.loginWithGoogle(id_token);
      const data = response.data;

      if (!data.success) {
        return { success: false, message: data.message || 'Error al autenticar con Google.' };
      }

      // Flujo MFA
      if (data.mfa_required) {
        _saveTempToken(data.mfa_challenge_token);
        setMaskedEmail(data.correo_enmascarado || '');
        setAuthStep('mfa_verify');
        return {
          success: true,
          step: 'mfa_verify',
          maskedEmail: data.correo_enmascarado,
          retry_after_seconds: data.retry_after_seconds,
          message: data.message,
        };
      }

      // Login directo (Dispositivo de Confianza o 2FA desactivado)
      _finalizeSession(data.access_token, data.usuario);
      return { success: true, step: 'authenticated' };

    } catch (error) {
      const message = error.response?.data?.message || 'Error al autenticar con Google.';
      return { success: false, message };
    }
  };

  // ─── Cambiar contraseña (primer acceso o voluntario) ──────────────────────
  const changePassword = async (nueva_contrasena, contrasena_actual = null) => {
    try {
      const response = await api.auth.changePassword(nueva_contrasena, contrasena_actual);
      const data = response.data;

      if (!data.success) {
        return { success: false, message: data.message };
      }

      if (data.token && data.usuario) {
        _finalizeSession(data.token, data.usuario);
      } else if (data.token) {
        _finalizeSession(data.token, user);
      } else {
        setAuthStep('authenticated');
      }

      return { success: true, message: data.message || 'Contraseña actualizada con éxito.', usuario: data.usuario || user };

    } catch (error) {
      const message = error.response?.data?.message || 'Error al cambiar la contraseña.';
      const errors = error.response?.data?.errors;
      const retryAfter = error.response?.data?.retry_after_seconds;

      return {
        success: false,
        message,
        errors,
        retry_after_seconds: retryAfter,
        status: error.response?.status,
      };
    }
  };

  // ─── Verificar código OTP de login (Email 2FA) ───────────────────────────
  const verifyMfa = async (otp_code) => {
    try {
      const response = await api.auth.mfa.verify(otp_code);
      const data = response.data;

      if (!data.success) {
        return { success: false, message: data.message };
      }

      _finalizeSession(data.access_token, data.usuario);
      return { success: true };

    } catch (error) {
      const message = error.response?.data?.message || 'Código de seguridad incorrecto.';
      return { success: false, message };
    }
  };

  // ─── Reenviar código OTP de login ────────────────────────────────────────
  const resendLoginOtp = async () => {
    try {
      const response = await api.auth.mfa.resendOtp();
      const data = response.data;

      if (data.correo_enmascarado) {
        setMaskedEmail(data.correo_enmascarado);
      }

      return {
        success: data.success,
        retry_after_seconds: data.retry_after_seconds || 60,
        message: data.message || 'Se ha enviado un nuevo código a tu correo.',
      };
    } catch (error) {
      const retryAfter = error.response?.data?.retry_after_seconds;
      const message = error.response?.data?.message || 'No se pudo reenviar el código. Por favor intente más tarde.';
      return { 
        success: false, 
        retry_after_seconds: retryAfter,
        message 
      };
    }
  };

  // ─── Verificar email de registro/activación ──────────────────────────────
  const verifyEmail = async (correo, codigo) => {
    try {
      const response = await api.auth.verifyEmail(correo, codigo);
      return { success: response.data.success, message: response.data.message };
    } catch (error) {
      const message = error.response?.data?.message || 'Error al verificar el correo.';
      return { success: false, message };
    }
  };

  // ─── Reenviar email de activación de cuenta ──────────────────────────────
  const resendVerificationEmail = async (correo) => {
    try {
      const response = await api.auth.resendVerificationEmail(correo);
      return { success: response.data.success, message: response.data.message };
    } catch (error) {
      const message = error.response?.data?.message || 'Error al reenviar el código de verificación.';
      return { success: false, message };
    }
  };

  // ─── Logout ───────────────────────────────────────────────────────────────
  const logout = async (reason = null) => {
    try {
      await api.auth.logout();
    } catch {
      // Ignorar errores en logout
    } finally {
      if (reason === 'inactivity') {
        sessionStorage.setItem('gianna_auth_notice', 'Tu sesión ha expirado automáticamente por inactividad (1 hora). Por favor, inicia sesión nuevamente.');
      }
      localStorage.removeItem('gianna_last_activity');
      localStorage.setItem('gianna_session_event', `logout:${Date.now()}`);
      _clearSession();
    }
  };

  // ─── Temporizador de Inactividad de 1 Hora (60 min) con sincronización entre pestañas ───
  useEffect(() => {
    if (!user || authStep !== 'authenticated') return;

    const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000; // 1 hora (60 minutos)
    const LAST_ACTIVITY_KEY = 'gianna_last_activity';

    // Inicializar timestamp al montar la sesión activa
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));

    let lastRecorded = Date.now();
    const recordActivity = () => {
      const now = Date.now();
      // Throttle: registrar en localStorage máximo cada 5 segundos
      if (now - lastRecorded > 5000) {
        lastRecorded = now;
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      }
    };

    const userEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    userEvents.forEach(evt => window.addEventListener(evt, recordActivity, { passive: true }));

    // Verificador periódico de inactividad cada 15 segundos
    const interval = setInterval(() => {
      const lastActivity = parseInt(localStorage.getItem(LAST_ACTIVITY_KEY) || String(Date.now()), 10);
      const elapsed = Date.now() - lastActivity;

      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        logout('inactivity');
      }
    }, 15000);

    // Sincronización de cierre de sesión entre pestañas
    const handleStorage = (e) => {
      if (e.key === 'gianna_session_event' && e.newValue?.startsWith('logout:')) {
        _clearSession();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      clearInterval(interval);
      userEvents.forEach(evt => window.removeEventListener(evt, recordActivity));
      window.removeEventListener('storage', handleStorage);
    };
  }, [user, authStep]);

  // ─── Helper: finalizar sesión exitosa (Cookie HttpOnly gestionada por el navegador) ──
  const _finalizeSession = useCallback((access_token, usuario) => {
    clearTempTokenHeader();
    setUser(_buildUserObj(usuario));
    setTempToken(null);
    setMaskedEmail('');
    setAuthStep('authenticated');
    localStorage.setItem('gianna_last_activity', String(Date.now()));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authStep,
        tempToken,
        maskedEmail,
        isAuthenticated: !!user,
        login,
        loginWithGoogle,
        logout,
        changePassword,
        verifyMfa,
        resendLoginOtp,
        verifyEmail,
        resendVerificationEmail,
        setAuthStep,
        finalizeSession: _finalizeSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  return context || defaultAuthValue;
};

export default AuthContext;
