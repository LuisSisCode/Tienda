import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/http/api';
import {
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Shield,
  Users,
  Sparkles,
  Copy,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { generateSecurePassword } from '../../shared/utils/passwordGenerator';

/* ─── Medidor de Fortaleza de Contraseña ────────────────────────────── */
const StrengthBar = ({ password }) => {
  const checks = [
    { label: 'Mínimo 12 caracteres', ok: password.length >= 12 },
    { label: 'Letra mayúscula', ok: /[A-Z]/.test(password) },
    { label: 'Letra minúscula', ok: /[a-z]/.test(password) },
    { label: 'Número', ok: /[0-9]/.test(password) },
    { label: 'Carácter especial', ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const strength =
    passed <= 1
      ? 'Muy débil'
      : passed <= 2
      ? 'Débil'
      : passed <= 3
      ? 'Regular'
      : passed === 4
      ? 'Fuerte'
      : 'Muy fuerte';
  const colors = [
    'bg-red-500',
    'bg-orange-500',
    'bg-yellow-500',
    'bg-blue-500',
    'bg-emerald-500',
  ];
  const color = colors[passed - 1] || 'bg-neutral-200';

  if (!password) return null;

  return (
    <div className="mt-2 space-y-1.5 animate-fade-in">
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${
              i < passed ? color : 'bg-neutral-200'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-neutral-400">
          Fortaleza:{' '}
          <strong
            className={
              passed >= 4
                ? 'text-emerald-500 font-bold'
                : passed >= 3
                ? 'text-yellow-500 font-bold'
                : 'text-red-500 font-bold'
            }
          >
            {strength}
          </strong>
        </span>
        <span className="text-neutral-400">{passed} de 5 requisitos</span>
      </div>
    </div>
  );
};

/* ─── ForgotPasswordPage ────────────────────────────────────────────── */
const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const { finalizeSession } = useAuth();

  const [activeTab, setActiveTab] = useState('personal'); // 'personal' | 'admin'

  // Form states para recuperación con clave maestra
  const [correo, setCorreo]                     = useState('');
  const [claveMaestra, setClaveMaestra]         = useState('');
  const [nuevaPassword, setNuevaPassword]       = useState('');
  const [confirmPassword, setConfirmPassword]   = useState('');
  const [showClaveMaestra, setShowClaveMaestra] = useState(false);
  const [showNueva, setShowNueva]               = useState(false);
  const [showConfirm, setShowConfirm]           = useState(false);
  const [suggestedKey, setSuggestedKey]         = useState('');
  const [copied, setCopied]                     = useState(false);

  const [loading, setLoading]                   = useState(false);
  const [error, setError]                       = useState('');
  const [success, setSuccess]                   = useState('');

  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const handleSugerirContrasena = () => {
    const pass = generateSecurePassword(14);
    setNuevaPassword(pass);
    setConfirmPassword(pass);
    setSuggestedKey(pass);
    setShowNueva(true);
    setShowConfirm(true);
    setError('');
  };

  const handleCopiarSugerida = async () => {
    if (!suggestedKey) return;
    try {
      await navigator.clipboard.writeText(suggestedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleMasterRecoverySubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!correo.trim()) {
      setError('Por favor, ingresa tu correo de administrador.');
      return;
    }

    if (!claveMaestra.trim()) {
      setError('Por favor, ingresa la clave maestra de recuperación.');
      return;
    }

    if (nuevaPassword.length < 12) {
      setError('La nueva contraseña debe tener al menos 12 caracteres.');
      return;
    }

    if (
      !/[A-Z]/.test(nuevaPassword) ||
      !/[a-z]/.test(nuevaPassword) ||
      !/[0-9]/.test(nuevaPassword) ||
      !/[^A-Za-z0-9]/.test(nuevaPassword)
    ) {
      setError('La contraseña debe incluir mayúscula, minúscula, número y carácter especial.');
      return;
    }

    if (nuevaPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.auth.recoverWithMasterKey(
        correo.trim(),
        claveMaestra.trim(),
        nuevaPassword
      );
      const data = response.data;

      if (data.success) {
        setSuccess('¡Contraseña restablecida con éxito! Ingresando al panel administrativo...');
        if (data.token && data.usuario && typeof finalizeSession === 'function') {
          finalizeSession(data.token, data.usuario);
        }
        redirectTimerRef.current = setTimeout(() => {
          navigate('/admin/dashboard', { replace: true });
        }, 1200);
      } else {
        setError(data.message || 'Error al restablecer la contraseña.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error al conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF8F5] p-4 md:p-8 relative overflow-hidden font-sans">

      {/* Círculos decorativos de fondo */}
      <div className="absolute top-0 right-0 w-[450px] h-[450px] rounded-full bg-[#E5D3BE]/40 blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 select-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full bg-[#FFD4D6]/50 blur-3xl pointer-events-none -translate-x-1/3 translate-y-1/3 select-none" />

      <div className="relative z-10 w-full max-w-[460px] mx-auto animate-fade-in">
        <div className="bg-white rounded-[28px] overflow-hidden border border-stone-200/80 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.08)]">

          {/* Header */}
          <div className="px-8 pt-8 pb-7 relative overflow-hidden text-white bg-gradient-to-r from-[#1c1214] via-[#2a1317] to-[#121214] border-b border-white/10">
            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#8C6D46]/10 blur-xl pointer-events-none" />
            <div className="relative z-10 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#8C6D46]/20 flex items-center justify-center border border-[#8C6D46]/40">
                <KeyRound size={18} className="text-[#E5D3BE]" />
              </div>
              <div>
                <h1 className="text-white font-extrabold text-base tracking-tight leading-none">
                  Recuperación de Acceso
                </h1>
                <p className="text-[#E5D3BE]/80 text-[10px] font-medium mt-0.5">
                  Gianna Moda
                </p>
              </div>
            </div>

            {/* Selector de Pestañas */}
            <div className="mt-5 grid grid-cols-2 p-1 rounded-xl bg-white/10 text-xs font-bold text-center">
              <button
                type="button"
                onClick={() => { setActiveTab('personal'); setError(''); }}
                className={`py-1.5 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'personal'
                    ? 'bg-[#8C6D46] text-white shadow-xs'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                <Users size={13} />
                <span>Personal</span>
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('admin'); setError(''); }}
                className={`py-1.5 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'admin'
                    ? 'bg-[#8C6D46] text-white shadow-xs'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                <Shield size={13} />
                <span>Administradora</span>
              </button>
            </div>
          </div>

          {/* Cuerpo */}
          <div className="px-8 py-7">

            {/* TAB 1: PERSONAL DE TIENDA */}
            {activeTab === 'personal' && (
              <div className="space-y-5 animate-fade-in">
                <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-3">
                  <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>Restablecimiento Asistido</span>
                  </div>
                  <p className="text-xs text-amber-900/80 leading-relaxed font-medium">
                    Por motivos de seguridad y auditoría interna, las contraseñas de las cuentas de personal (Cajeros y Encargados) son restablecidas directamente por la <strong>Administración de la tienda</strong>.
                  </p>
                  <div className="pt-1 text-[11px] text-amber-800 space-y-1">
                    <p className="flex items-center gap-1.5 font-bold">
                      <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 inline-flex items-center justify-center text-[10px]">1</span>
                      Solicita el reseteo a Sonia (Administradora).
                    </p>
                    <p className="flex items-center gap-1.5 font-bold">
                      <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 inline-flex items-center justify-center text-[10px]">2</span>
                      Te generará una nueva contraseña en segundos desde el sistema.
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/login')}
                    className="w-full py-3 flex items-center justify-center gap-2 rounded-full text-white text-xs font-bold bg-[#1A1A1A] hover:bg-black transition-all cursor-pointer shadow-md"
                  >
                    <ArrowLeft size={14} />
                    <span>Volver al Inicio de Sesión</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: RECUPERACIÓN ADMINISTRADORA (CLAVE MAESTRA) */}
            {activeTab === 'admin' && (
              <div className="space-y-4 animate-fade-in">
                <p className="text-xs text-[#524941] font-medium leading-relaxed">
                  Recuperación de emergencia para administradores mediante la Clave Maestra de Seguridad.
                </p>

                {/* Error */}
                {error && (
                  <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                    <AlertCircle size={14} className="shrink-0 text-rose-500 mt-0.5" />
                    <p className="text-[11px] font-semibold text-rose-600 leading-snug">{error}</p>
                  </div>
                )}

                {/* Éxito */}
                {success && (
                  <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 animate-fade-in">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600 mt-0.5" />
                    <p className="text-[11px] font-semibold text-emerald-800 leading-snug">{success}</p>
                  </div>
                )}

                <form onSubmit={handleMasterRecoverySubmit} className="space-y-3.5" noValidate>
                  {/* Correo */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                      Correo de Administrador
                    </label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                      <input
                        type="email"
                        value={correo}
                        onChange={(e) => setCorreo(e.target.value)}
                        placeholder="villalbasonia029@gmail.com"
                        required
                        className="w-full pl-10 pr-3.5 py-2.5 text-xs font-semibold text-neutral-800 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#8C6D46] focus:bg-white transition-all"
                      />
                    </div>
                  </div>

                  {/* Clave Maestra */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                      Clave Maestra de Emergencia
                    </label>
                    <div className="relative">
                      <KeyRound size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                      <input
                        type={showClaveMaestra ? 'text' : 'password'}
                        value={claveMaestra}
                        onChange={(e) => setClaveMaestra(e.target.value)}
                        placeholder="Clave maestra de la tienda"
                        required
                        className="w-full pl-10 pr-10 py-2.5 text-xs font-mono font-semibold text-neutral-800 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#8C6D46] focus:bg-white transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowClaveMaestra(!showClaveMaestra)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                      >
                        {showClaveMaestra ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Sugerencia de Contraseña */}
                  <div className="p-2.5 bg-neutral-50 rounded-xl border border-neutral-200/80 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-neutral-600">¿Deseas una contraseña recomendada?</span>
                      <button
                        type="button"
                        onClick={handleSugerirContrasena}
                        className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-[#8C6D46] border border-[#8C6D46]/30 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        <Sparkles size={11} className="text-[#8C6D46]" />
                        <span>Sugerir clave</span>
                      </button>
                    </div>

                    {suggestedKey && (
                      <div className="flex items-center justify-between p-1.5 rounded-lg bg-white border border-neutral-200">
                        <span className="font-mono text-xs font-bold text-neutral-800 tracking-wider select-all">{suggestedKey}</span>
                        <button
                          type="button"
                          onClick={handleCopiarSugerida}
                          className="px-2 py-0.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {copied ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                          <span>{copied ? 'Copiada' : 'Copiar'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Nueva Contraseña */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                      Nueva Contraseña
                    </label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                      <input
                        type={showNueva ? 'text' : 'password'}
                        value={nuevaPassword}
                        onChange={(e) => setNuevaPassword(e.target.value)}
                        placeholder="Mínimo 12 caracteres"
                        required
                        className="w-full pl-10 pr-10 py-2.5 text-xs font-semibold text-neutral-800 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#8C6D46] focus:bg-white transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNueva(!showNueva)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                      >
                        {showNueva ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <StrengthBar password={nuevaPassword} />
                  </div>

                  {/* Confirmar Contraseña */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                      Confirmar Contraseña
                    </label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                      <input
                        type={showConfirm ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repite la contraseña"
                        required
                        className="w-full pl-10 pr-10 py-2.5 text-xs font-semibold text-neutral-800 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#8C6D46] focus:bg-white transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                      >
                        {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !!success}
                    className="w-full mt-2 py-3 flex items-center justify-center gap-2 rounded-full text-white text-xs font-bold bg-[#8C6D46] hover:bg-[#6E5430] shadow-md shadow-[#8C6D46]/25 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                  >
                    {loading ? (
                      <><span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" /><span>Restableciendo...</span></>
                    ) : (
                      <><span>Restablecer y Entrar al Sistema</span><ArrowRight size={14} strokeWidth={2.5} /></>
                    )}
                  </button>
                </form>

                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/login')}
                    className="text-xs text-[#524941] hover:text-[#1A1A1A] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1 mx-auto"
                  >
                    <ArrowLeft size={12} />
                    <span>Volver al login</span>
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
