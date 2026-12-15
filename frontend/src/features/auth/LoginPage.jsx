import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, Eye, EyeOff, AlertCircle, ArrowLeft, Clock } from 'lucide-react';

const LoginPage = () => {
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const savedNotice = sessionStorage.getItem('gianna_auth_notice');
    if (savedNotice) {
      setNotice(savedNotice);
      sessionStorage.removeItem('gianna_auth_notice');
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && !authLoading) {
      const returnUrl = sessionStorage.getItem('gianna_return_url');
      if (returnUrl) {
        sessionStorage.removeItem('gianna_return_url');
        navigate(returnUrl, { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    }
  }, [isAuthenticated, authLoading, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!correo.trim() || !contrasena) {
      setError('Por favor, complete todos los campos.');
      return;
    }

    setLoading(true);
    try {
      const res = await login(correo.trim(), contrasena);

      if (!res.success) {
        setError(res.message || 'Credenciales incorrectas.');
        return;
      }

      switch (res.step) {
        case 'change_password':
          navigate('/admin/auth/change-password');
          break;
        case 'mfa_verify':
          navigate('/admin/auth/mfa/verify', {
            state: {
              maskedEmail: res.maskedEmail,
              retry_after_seconds: res.retry_after_seconds,
            }
          });
          break;
        default: {
          const returnUrl = sessionStorage.getItem('gianna_return_url');
          if (returnUrl) {
            sessionStorage.removeItem('gianna_return_url');
            navigate(returnUrl, { replace: true });
          } else {
            navigate('/admin/dashboard', { replace: true });
          }
        }
      }
    } catch {
      setError('Error inesperado. Por favor, intente de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF8F5] p-4 md:p-8 relative overflow-hidden font-sans">

      {/* ── Luces de fondo decorativas en tono pastel suave ── */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] rounded-full bg-[#E5D3BE]/40 blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 select-none" />
      <div className="absolute bottom-0 left-0 w-[550px] h-[550px] rounded-full bg-[#FFD4D6]/50 blur-3xl pointer-events-none -translate-x-1/3 translate-y-1/3 select-none" />

      {/* ── Tarjeta principal ── */}
      <div className="relative z-10 w-full max-w-[940px] bg-white/90 backdrop-blur-md rounded-[32px] overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.08)] border border-stone-200/80 flex flex-col md:flex-row">

        {/* ════════ PANEL IZQUIERDO (Editorial Branding) ════════ */}
        <div className="w-full md:w-[45%] bg-gradient-to-br from-[#1c1214] via-[#2a1317] to-[#121214] text-white p-8 md:p-12 flex flex-col justify-between relative overflow-hidden min-h-[320px] md:min-h-[540px] shrink-0">

          {/* Header del Panel Izquierdo: Insignia de la marca */}
          <div className="flex items-center gap-2.5 relative z-10">
            <span className="text-[11px] font-black tracking-[0.25em] uppercase text-[#E5D3BE]">
              Gianna Moda
            </span>
          </div>

          {/* Texto central */}
          <div className="my-auto py-6 relative z-10">
            <h2 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-none">
              Iniciar Sesión
            </h2>
            <div className="w-14 h-1 bg-gradient-to-r from-[#8C6D46] via-[#E5D3BE] to-[#D3101C] rounded-full mt-4 mb-4" />

            {/* Frase animada */}
            <div className="overflow-hidden">
              <p className="text-xs md:text-sm font-medium text-gray-300 leading-relaxed max-w-[280px]">
                "Donde la moda encuentra su verdadera elegancia y exclusividad."
              </p>
            </div>
          </div>

          {/* Decoración inferior interior */}
          <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-[#8C6D46]/10 blur-xl pointer-events-none" />
        </div>

        {/* ── Elemento decorativo circular flotante centrado sobre la línea divisoria ── */}
        <div
          className="hidden md:flex absolute left-[45%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-14 h-14 rounded-full bg-[#8C6D46] text-white items-center justify-center shadow-xl border-2 border-white pointer-events-none select-none"
          aria-hidden="true"
        >
          <ArrowLeft size={20} strokeWidth={2.5} />
        </div>

        {/* ════════ PANEL DERECHO (Formulario con Campos Oscuros) ════════ */}
        <div className="w-full md:w-[55%] bg-[#FAF8F5] p-8 md:p-12 flex flex-col justify-between relative overflow-hidden">

          {/* Círculo decorativo tenue */}
          <div className="absolute top-0 right-0 w-40 h-40 rounded-full bg-[#8C6D46]/10 blur-2xl pointer-events-none translate-x-12 -translate-y-12 select-none" />

          {/* Header del Formulario */}
          <div className="text-center relative z-10 mb-6">
            <img
              src="/LogoG.svg"
              alt="Gianna Moda Logo"
              className="w-20 h-20 object-contain mx-auto mb-3 filter drop-shadow-[0_4px_12px_rgba(140,109,70,0.2)]"
            />
            <h2 className="text-xl font-bold tracking-tight text-[#1A1A1A]">
              ¡Bienvenido de Nuevo!
            </h2>
            <p className="text-xs text-[#8C6D46] font-extrabold tracking-wider uppercase mt-1">
              Gestión de Inventario & Control
            </p>
          </div>

          {/* Notificación de Sesión Expirada por Inactividad */}
          {notice && (
            <div className="mb-4 flex items-center gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 animate-fadeIn">
              <Clock size={16} className="shrink-0 text-amber-600" />
              <span>{notice}</span>
            </div>
          )}

          {/* Alerta de Error */}
          {error && (
            <div className="mb-4 flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 animate-shake">
              <AlertCircle size={15} className="shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Formulario */}
          <form onSubmit={handleSubmit} className="space-y-4 relative z-10" noValidate>

            {/* Campo Correo OSCURO */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="correo" className="text-[10px] font-bold text-[#524941] tracking-wider uppercase select-none">
                Correo Electrónico
              </label>
              <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6D46] transition-colors pointer-events-none">
                  <Mail size={16} />
                </span>
                <input
                  id="correo"
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="ejemplo@gmail.com"
                  autoComplete="email"
                  required
                  className="w-full pl-11 pr-4 py-3 text-sm font-medium text-white bg-[#18181b] border border-stone-800 rounded-full outline-none transition-all focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 placeholder:text-gray-300 shadow-inner"
                />
              </div>
            </div>

            {/* Campo Contraseña OSCURO */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="contrasena" className="text-[10px] font-bold text-[#524941] tracking-wider uppercase select-none">
                Contraseña
              </label>
              <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6D46] transition-colors pointer-events-none">
                  <Lock size={16} />
                </span>
                <input
                  id="contrasena"
                  type={showPassword ? 'text' : 'password'}
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  className="w-full pl-11 pr-11 py-3 text-sm font-medium text-white bg-[#18181b] border border-stone-800 rounded-full outline-none transition-all focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 placeholder:text-gray-300 shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="flex justify-end pr-1">
                <button
                  type="button"
                  onClick={() => navigate('/admin/auth/forgot-password')}
                  className="text-[11px] font-semibold text-[#8C6D46] hover:text-[#6E5430] hover:underline transition-colors cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </div>

            {/* Botón Iniciar Sesión */}
            <button
              type="submit"
              id="btn-login"
              disabled={loading}
              className="mt-2 w-full py-3.5 flex items-center justify-center gap-2 rounded-full text-white text-sm font-bold bg-[#8C6D46] hover:bg-[#6E5430] shadow-md shadow-[#8C6D46]/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                <span>Iniciar Sesión</span>
              )}
            </button>
          </form>

          {/* Footer del Panel Derecho */}
          <div className="mt-8 pt-4 border-t border-stone-200/80 text-center text-xs text-[#524941] font-medium relative z-10">
            <span>¿No tienes una cuenta? </span>
            <a
              href="mailto:contacto@americangianna.com?subject=Solicitud de acceso al panel administrativo"
              className="text-[#8C6D46] font-bold hover:underline ml-1 inline-block"
            >
              Habla con el Admin
            </a>
          </div>

        </div>

      </div>
    </div>
  );
};

export default LoginPage;