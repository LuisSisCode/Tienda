import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, Eye, EyeOff, AlertCircle, CheckCircle2, ArrowRight, ShieldAlert, Sparkles, Copy, Check } from 'lucide-react';
import { generateSecurePassword } from '../../shared/utils/passwordGenerator';

/* ─── Indicador de fortaleza de contraseña ──────────────────── */
const StrengthBar = ({ password }) => {
  const checks = [
    { label: 'Mínimo 12 caracteres', ok: password.length >= 12 },
    { label: 'Letra mayúscula', ok: /[A-Z]/.test(password) },
    { label: 'Letra minúscula', ok: /[a-z]/.test(password) },
    { label: 'Número', ok: /[0-9]/.test(password) },
    { label: 'Carácter especial', ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const strength = passed <= 1 ? 'Muy débil' : passed <= 2 ? 'Débil' : passed <= 3 ? 'Regular' : passed === 4 ? 'Fuerte' : 'Muy fuerte';
  const colors   = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-blue-500', 'bg-emerald-500'];
  const color    = colors[passed - 1] || 'bg-neutral-200';

  if (!password) return null;

  return (
    <div className="mt-1 space-y-2 animate-fade-in-up">
      {/* Barras */}
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${i < passed ? color : 'bg-neutral-200'}`}
          />
        ))}
      </div>
      <p className="text-[10px] font-semibold text-neutral-400">
        Fortaleza: <span className={`font-bold ${passed >= 4 ? 'text-emerald-500' : passed >= 3 ? 'text-yellow-500' : 'text-red-500'}`}>{strength}</span>
      </p>
      {/* Checklist */}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5">
        {checks.map((c) => (
          <li key={c.label} className={`flex items-center gap-1 text-[9px] font-medium transition-colors ${c.ok ? 'text-emerald-600' : 'text-neutral-300'}`}>
            <CheckCircle2 size={9} className={c.ok ? 'text-emerald-500' : 'text-neutral-200'} />
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ─── ChangePasswordPage ─────────────────────────────────────── */
const ChangePasswordPage = () => {
  const [nueva, setNueva]           = useState('');
  const [confirma, setConfirma]     = useState('');
  const [showNueva, setShowNueva]   = useState(false);
  const [showConf, setShowConf]     = useState(false);
  const [error, setError]           = useState('');
  const [success, setSuccess]       = useState('');
  const [loading, setLoading]       = useState(false);
  const [suggestedKey, setSuggestedKey] = useState('');
  const [copied, setCopied]         = useState(false);

  const redirectTimerRef = useRef(null);
  const { changePassword, logout } = useAuth();
  const navigate = useNavigate();

  // Cleanup de timers al desmontar
  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleSugerirContrasena = () => {
    const pass = generateSecurePassword(14);
    setNueva(pass);
    setConfirma(pass);
    setSuggestedKey(pass);
    setShowNueva(true);
    setShowConf(true);
    setError('');
  };

  const handleCopiarSugerida = async () => {
    if (!suggestedKey) return;
    try {
      await navigator.clipboard.writeText(suggestedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback manual
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (nueva.length < 12) {
      setError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (nueva !== confirma) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const res = await changePassword(nueva);
      if (res.success) {
        setSuccess('¡Contraseña actualizada con éxito! Ingresando al panel...');
        redirectTimerRef.current = setTimeout(() => {
          navigate('/admin/dashboard', { replace: true });
        }, 1000);
      } else {
        setError(res.message || 'Error al cambiar la contraseña.');
      }
    } catch {
      setError('Error inesperado. Por favor, intente de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF8F5] p-4 md:p-8 relative overflow-hidden font-sans">

      {/* Fondo */}
      <div className="absolute top-0 right-0 w-[450px] h-[450px] rounded-full bg-[#E5D3BE]/40 blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 select-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full bg-[#FFD4D6]/50 blur-3xl pointer-events-none -translate-x-1/3 translate-y-1/3 select-none" />

      <div className="relative z-10 w-full max-w-[460px] mx-auto animate-fade-in">
        <div className="bg-white rounded-[28px] overflow-hidden border border-stone-200/80 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.08)]">

          {/* Header */}
          <div className="px-8 pt-8 pb-7 relative overflow-hidden text-white bg-gradient-to-r from-[#1c1214] via-[#2a1317] to-[#121214] border-b border-white/10">
            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#8C6D46]/10 blur-xl pointer-events-none" />
            <div className="relative z-10 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#8C6D46]/20 flex items-center justify-center border border-[#8C6D46]/40">
                <ShieldAlert size={18} className="text-[#E5D3BE]" />
              </div>
              <div>
                <h1 className="text-white font-extrabold text-base tracking-tight leading-none">Cambiar Contraseña</h1>
                <p className="text-[#E5D3BE]/80 text-[10px] font-medium mt-0.5">Primer acceso — obligatorio</p>
              </div>
            </div>
          </div>

          {/* Cuerpo */}
          <div className="px-8 py-7">
            <p className="text-xs text-[#524941] font-medium mb-6 leading-relaxed">
              Por seguridad, debes establecer una nueva contraseña antes de continuar. Debe ser diferente a la contraseña temporal.
            </p>

            {/* Error */}
            {error && (
              <div key={error} className="mb-4 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                <AlertCircle size={13} className="shrink-0 text-rose-500 mt-0.5" />
                <p className="text-[11px] font-semibold text-rose-600 leading-snug">{error}</p>
              </div>
            )}

            {/* Éxito */}
            {success && (
              <div className="mb-4 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 animate-fade-in">
                <CheckCircle2 size={13} className="shrink-0 text-emerald-600 mt-0.5" />
                <p className="text-[11px] font-semibold text-emerald-800 leading-snug">{success}</p>
              </div>
            )}

            {/* Sugerencia de Contraseña */}
            <div className="mb-4 p-3 bg-neutral-50 rounded-2xl border border-neutral-200/80 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-neutral-700">¿Deseas una clave recomendada?</span>
                <button
                  type="button"
                  onClick={handleSugerirContrasena}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-[#8C6D46] border border-[#8C6D46]/30 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95"
                >
                  <Sparkles size={13} className="text-[#8C6D46]" />
                  <span>Sugerir Contraseña</span>
                </button>
              </div>

              {suggestedKey && (
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-neutral-200">
                  <span className="font-mono text-xs font-bold text-neutral-800 tracking-wider select-all">{suggestedKey}</span>
                  <button
                    type="button"
                    onClick={handleCopiarSugerida}
                    className="px-2 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{copied ? 'Copiada' : 'Copiar'}</span>
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Nueva contraseña */}
              <div className="flex flex-col gap-1">
                <label htmlFor="nueva" className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                  Nueva contraseña
                </label>
                <div className="relative group">
                  <Lock size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6D46] transition-colors pointer-events-none" />
                  <input
                    id="nueva"
                    type={showNueva ? 'text' : 'password'}
                    value={nueva}
                    onChange={(e) => setNueva(e.target.value)}
                    placeholder="Mín. 12 caracteres"
                    autoComplete="new-password"
                    required
                    className="w-full pl-11 pr-10 py-3 text-sm font-medium text-white bg-[#18181b] border border-stone-800 rounded-full outline-none transition-all placeholder:text-gray-500 focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 shadow-inner"
                  />
                  <button type="button" tabIndex={-1} onClick={() => setShowNueva(!showNueva)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer">
                    {showNueva ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <StrengthBar password={nueva} />
              </div>

              {/* Confirmar contraseña */}
              <div className="flex flex-col gap-1">
                <label htmlFor="confirma" className="text-[10px] font-bold text-[#524941] tracking-[0.12em] uppercase">
                  Confirmar contraseña
                </label>
                <div className="relative group">
                  <Lock size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6D46] transition-colors pointer-events-none" />
                  <input
                    id="confirma"
                    type={showConf ? 'text' : 'password'}
                    value={confirma}
                    onChange={(e) => setConfirma(e.target.value)}
                    placeholder="Repite la nueva contraseña"
                    autoComplete="new-password"
                    required
                    className={`w-full pl-11 pr-10 py-3 text-sm font-medium text-white bg-[#18181b] border rounded-full outline-none transition-all placeholder:text-gray-500 focus:ring-2 shadow-inner
                      ${confirma && confirma !== nueva ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20' : 'border-stone-800 focus:border-[#8C6D46] focus:ring-[#8C6D46]/20'}`}
                  />
                  <button type="button" tabIndex={-1} onClick={() => setShowConf(!showConf)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer">
                    {showConf ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {confirma && confirma !== nueva && (
                  <p className="text-[10px] text-rose-500 font-semibold">Las contraseñas no coinciden</p>
                )}
              </div>

              <button
                type="submit"
                id="btn-change-password"
                disabled={loading || !!success}
                className="w-full mt-2 py-3.5 flex items-center justify-center gap-2 rounded-full text-white text-sm font-bold bg-[#8C6D46] hover:bg-[#6E5430] shadow-md shadow-[#8C6D46]/25 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
              >
                {loading ? (
                  <><span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /><span>Guardando...</span></>
                ) : (
                  <><span>Establecer contraseña</span><ArrowRight size={15} strokeWidth={2.5} /></>
                )}
              </button>
            </form>

            <div className="mt-4 text-center">
              <button
                onClick={() => { logout(); navigate('/admin/login'); }}
                className="text-xs text-[#524941] hover:text-[#1A1A1A] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1 mx-auto"
              >
                Cancelar y volver al login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChangePasswordPage;
