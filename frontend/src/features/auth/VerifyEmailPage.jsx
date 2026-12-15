import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle, CheckCircle2, Mail, ArrowRight, RotateCw, ArrowLeft, ShieldCheck } from 'lucide-react';

/* ─── VerifyEmailPage (Activación de Cuenta / Registro) ─────────────── */
const VerifyEmailPage = () => {
  const location = useLocation();
  const initialEmail = location.state?.correo || '';
  
  const [correo, setCorreo]           = useState(initialEmail);
  const [digits, setDigits]           = useState(['', '', '', '', '', '']);
  const [error, setError]             = useState('');
  const [success, setSuccess]         = useState('');
  const [loading, setLoading]         = useState(false);
  const [resending, setResending]     = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [cooldown, setCooldown]       = useState(0);

  const refs = useRef([]);
  const redirectTimerRef = useRef(null);
  const { verifyEmail, resendVerificationEmail } = useAuth();
  const navigate = useNavigate();

  // Auto-focus primer dígito y cleanup de timers al desmontar
  useEffect(() => {
    if (initialEmail) {
      refs.current[0]?.focus();
    }
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, [initialEmail]);

  useEffect(() => {
    let timer;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  const otp = digits.join('');

  const handleChange = (index, value) => {
    const char = value.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = char;
    setDigits(next);
    setError('');
    setResendMessage('');

    if (char && index < 5) {
      refs.current[index + 1]?.focus();
    }

    if (char && index === 5) {
      const fullOtp = [...next].join('');
      if (fullOtp.length === 6 && correo.trim()) {
        submitVerification(fullOtp);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) refs.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < 5) refs.current[index + 1]?.focus();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length > 0) {
      const newDigits = ['', '', '', '', '', ''];
      pasted.split('').forEach((char, idx) => {
        if (idx < 6) newDigits[idx] = char;
      });
      setDigits(newDigits);
      if (pasted.length === 6 && correo.trim()) {
        submitVerification(pasted);
      }
    }
  };

  const submitVerification = async (code) => {
    if (!correo.trim()) {
      setError('Por favor ingrese su correo electrónico.');
      return;
    }
    if (code.length !== 6) return;

    setError('');
    setResendMessage('');
    setLoading(true);

    try {
      const res = await verifyEmail(correo.trim(), code);
      if (res.success) {
        setSuccess('¡Cuenta activada con éxito! Redirigiendo a inicio de sesión...');
        redirectTimerRef.current = setTimeout(() => navigate('/admin/login', { replace: true }), 2000);
      } else {
        setError(res.message || 'Código de verificación inválido o expirado.');
        setDigits(['', '', '', '', '', '']);
        refs.current[0]?.focus();
      }
    } catch {
      setError('Error al procesar la verificación. Intente de nuevo.');
      setDigits(['', '', '', '', '', '']);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!correo.trim()) {
      setError('Por favor ingrese su correo para reenviar el código.');
      return;
    }
    if (cooldown > 0 || resending) return;

    setResending(true);
    setError('');
    setResendMessage('');

    try {
      const res = await resendVerificationEmail(correo.trim());
      if (res.success) {
        setResendMessage(res.message || 'Código de activación reenviado.');
        setCooldown(60);
      } else {
        setError(res.message || 'No se pudo reenviar el código.');
      }
    } catch {
      setError('Error al solicitar reenvío.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitVerification(otp);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF8F5] p-4 md:p-8 relative overflow-hidden font-sans">
      
      {/* Luces decorativas estilo Pastel Suave */}
      <div className="absolute top-0 right-0 w-[450px] h-[450px] rounded-full bg-[#E5D3BE]/40 blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 select-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full bg-[#FFD4D6]/50 blur-3xl pointer-events-none -translate-x-1/3 translate-y-1/3 select-none" />

      <div className="relative z-10 w-full max-w-[460px] mx-auto animate-fade-in">
        <div className="bg-white rounded-[28px] overflow-hidden border border-stone-200/80 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.08)]">

          {/* Header */}
          <div className="px-8 pt-8 pb-7 text-white bg-gradient-to-r from-[#1c1214] via-[#2a1317] to-[#121214] border-b border-white/10 relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#8C6D46]/10 blur-xl pointer-events-none" />
            <div className="relative z-10 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#8C6D46]/20 flex items-center justify-center border border-[#8C6D46]/40 shrink-0">
                <ShieldCheck size={22} className="text-[#E5D3BE]" />
              </div>
              <div>
                <h1 className="text-white font-extrabold text-lg leading-tight">Activar Cuenta</h1>
                <p className="text-[#E5D3BE]/80 text-xs font-medium mt-0.5">
                  Verificación de correo electrónico
                </p>
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="px-8 py-8">
            <p className="text-xs text-[#524941] font-medium text-center mb-6 leading-relaxed">
              Ingresa el correo registrado y el código de <strong>6 dígitos</strong> enviado a tu bandeja de entrada para activar tu cuenta.
            </p>

            {error && (
              <div key={error} className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                <AlertCircle size={15} className="shrink-0 text-rose-500 mt-0.5" />
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              </div>
            )}

            {resendMessage && (
              <div className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200 animate-fade-in">
                <CheckCircle2 size={15} className="shrink-0 text-amber-600 mt-0.5" />
                <p className="text-xs font-semibold text-amber-800">{resendMessage}</p>
              </div>
            )}

            {success && (
              <div className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-emerald-50 border border-emerald-200 animate-fade-in">
                <CheckCircle2 size={15} className="shrink-0 text-emerald-600 mt-0.5" />
                <p className="text-xs font-semibold text-emerald-800">{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              
              {/* Campo Correo OSCURO */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="verify-correo" className="text-[10px] font-bold text-[#524941] tracking-wider uppercase select-none">
                  Correo Electrónico
                </label>
                <div className="relative group">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6D46] transition-colors pointer-events-none">
                    <Mail size={16} />
                  </span>
                  <input
                    id="verify-correo"
                    type="email"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    placeholder="ejemplo@gmail.com"
                    autoComplete="email"
                    required
                    className="w-full pl-11 pr-4 py-3 text-sm font-medium text-white bg-[#18181b] border border-stone-800 rounded-full outline-none transition-all focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 placeholder:text-gray-500 shadow-inner"
                  />
                </div>
              </div>

              {/* Digits OTP OSCUROS */}
              <div className="flex flex-col gap-1.5 pt-2">
                <label className="text-[10px] font-bold text-[#524941] tracking-wider uppercase text-center select-none">
                  Código de 6 Dígitos
                </label>
                <div className="flex justify-center gap-2 md:gap-2.5" onPaste={handlePaste}>
                  {digits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => (refs.current[i] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={d}
                      onChange={(e) => handleChange(i, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(i, e)}
                      disabled={loading || !!success}
                      aria-label={`Dígito ${i + 1}`}
                      className={`w-11 h-13 md:w-12 md:h-14 text-center text-2xl font-black rounded-xl border outline-none transition-all duration-200 bg-[#18181b] text-white
                        ${d ? 'border-[#8C6D46] bg-[#8C6D46]/20 text-[#E5D3BE]' : 'border-stone-800'}
                        focus:border-[#8C6D46] focus:ring-3 focus:ring-[#8C6D46]/20
                        disabled:opacity-50 disabled:cursor-not-allowed`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                id="btn-confirm-verify-email"
                disabled={loading || otp.length !== 6 || !correo.trim() || !!success}
                className="w-full mt-2 py-3.5 flex items-center justify-center gap-2 rounded-full text-white text-sm font-bold bg-[#8C6D46] hover:bg-[#6E5430] shadow-md shadow-[#8C6D46]/25 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <>
                    <span>Activar Cuenta</span>
                    <ArrowRight size={16} strokeWidth={2.5} />
                  </>
                )}
              </button>
            </form>

            {/* Footer */}
            <div className="mt-6 pt-5 border-t border-stone-200/80 flex flex-col items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-[#524941] font-medium">
                <span>¿No recibiste el código?</span>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || resending || loading || !correo.trim() || !!success}
                  className="text-[#8C6D46] hover:text-[#6E5430] font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <RotateCw size={12} className={resending ? 'animate-spin' : ''} />
                  <span>
                    {cooldown > 0 ? `Reenviar en ${cooldown}s` : 'Reenviar código'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('/admin/login')}
                className="text-xs text-[#524941] hover:text-[#1A1A1A] font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <ArrowLeft size={13} />
                <span>Volver al inicio de sesión</span>
              </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
