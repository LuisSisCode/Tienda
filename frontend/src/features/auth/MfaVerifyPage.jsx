import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle, CheckCircle2, Mail, ArrowRight, RotateCw, ArrowLeft } from 'lucide-react';

/* ─── MfaVerifyPage (Email OTP 2FA) ─────────────────────────────────── */
const MfaVerifyPage = () => {
  const location = useLocation();
  const initialCooldown = location.state?.retry_after_seconds !== undefined ? Number(location.state.retry_after_seconds) : 60;

  const [digits, setDigits]           = useState(['', '', '', '', '', '']);
  const [error, setError]             = useState('');
  const [success, setSuccess]         = useState('');
  const [loading, setLoading]         = useState(false);
  const [resending, setResending]     = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [cooldown, setCooldown]       = useState(initialCooldown);

  const refs = useRef([]);
  const redirectTimerRef = useRef(null);
  const { verifyMfa, resendLoginOtp, logout, maskedEmail } = useAuth();
  const navigate = useNavigate();

  const displayMaskedEmail = maskedEmail || location.state?.maskedEmail || '';

  // Auto-focus primer input y cleanup de timers al desmontar
  useEffect(() => {
    refs.current[0]?.focus();
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  // Manejo del contador de cooldown para reenvío y limpieza al expirar
  useEffect(() => {
    let timer;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            setResendMessage('');
            return 0;
          }
          return prev - 1;
        });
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

    // Avanzar al siguiente campo si se ingresó un dígito
    if (char && index < 5) {
      refs.current[index + 1]?.focus();
    }

    // Auto-submit si se completan los 6 dígitos
    if (char && index === 5) {
      const fullOtp = [...next].join('');
      if (fullOtp.length === 6) {
        submitOtp(fullOtp);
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
      if (pasted.length === 6) {
        submitOtp(pasted);
      } else {
        const nextFocus = Math.min(pasted.length, 5);
        refs.current[nextFocus]?.focus();
      }
    }
  };

  const submitOtp = async (code) => {
    if (code.length !== 6) return;
    setError('');
    setResendMessage('');
    setLoading(true);

    try {
      const res = await verifyMfa(code);
      if (res.success) {
        setSuccess('¡Código verificado! Ingresando al panel...');
        const returnUrl = sessionStorage.getItem('gianna_return_url');
        if (returnUrl) {
          sessionStorage.removeItem('gianna_return_url');
        }
        redirectTimerRef.current = setTimeout(() => navigate(returnUrl || '/admin/dashboard'), 1200);
      } else {
        setError(res.message || 'Código incorrecto. Intente nuevamente.');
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
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError('');
    setResendMessage('');

    try {
      const res = await resendLoginOtp();
      if (res.success) {
        setResendMessage(res.message || 'Nuevo código enviado con éxito.');
        setCooldown(res.retry_after_seconds || 60);
        setDigits(['', '', '', '', '', '']);
        refs.current[0]?.focus();
      } else {
        if (res.retry_after_seconds) {
          setCooldown(res.retry_after_seconds);
        }
        setError(res.message || 'No se pudo reenviar el código.');
      }
    } catch {
      setError('Error al solicitar reenvío de código.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitOtp(otp);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF8F5] p-4 md:p-8 relative overflow-hidden font-sans">
      
      {/* ── Luces decorativas estilo Pastel Suave ── */}
      <div className="absolute top-0 right-0 w-[450px] h-[450px] rounded-full bg-[#E5D3BE]/40 blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 select-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full bg-[#FFD4D6]/50 blur-3xl pointer-events-none -translate-x-1/3 translate-y-1/3 select-none" />

      <div className="relative z-10 w-full max-w-[460px] mx-auto animate-fade-in">
        <div
          className="bg-white rounded-[28px] overflow-hidden border border-stone-200/80 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.08)]"
        >

          {/* ════════ HEADER DE SEGURIDAD ════════ */}
          <div 
            className="px-8 pt-8 pb-7 relative overflow-hidden text-white bg-gradient-to-r from-[#1c1214] via-[#2a1317] to-[#121214] border-b border-white/10"
          >
            <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#8C6D46]/10 blur-xl pointer-events-none" />
            <div className="relative z-10 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#8C6D46]/20 flex items-center justify-center border border-[#8C6D46]/40 shrink-0">
                <Mail size={22} className="text-[#E5D3BE]" />
              </div>
              <div>
                <h1 className="text-white font-extrabold text-lg leading-tight">Código de Seguridad</h1>
                <p className="text-[#E5D3BE]/80 text-xs font-medium mt-0.5">
                  Verificación de identidad en 2 pasos
                </p>
              </div>
            </div>
          </div>

          {/* ════════ CUERPO DEL FORMULARIO ════════ */}
          <div className="px-8 py-8">
            <div className="text-center mb-6">
              <p className="text-xs text-[#524941] font-medium leading-relaxed">
                Hemos enviado un código de seguridad de <strong>6 dígitos</strong> a:
              </p>
              {displayMaskedEmail ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-[#8C6D46]/10 border border-[#8C6D46]/30 text-[#8C6D46] rounded-full text-xs font-bold font-mono">
                  <Mail size={13} />
                  <span>{displayMaskedEmail}</span>
                </div>
              ) : (
                <span className="text-xs font-bold text-[#1A1A1A] block mt-1">tu correo electrónico</span>
              )}
            </div>

            {/* Error */}
            {error && (
              <div key={error} className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                <AlertCircle size={15} className="shrink-0 text-rose-500 mt-0.5" />
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              </div>
            )}

            {/* Reenvío exitoso */}
            {resendMessage && (
              <div className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200 animate-fade-in">
                <CheckCircle2 size={15} className="shrink-0 text-amber-600 mt-0.5" />
                <p className="text-xs font-semibold text-amber-800">{resendMessage}</p>
              </div>
            )}

            {/* Éxito al verificar */}
            {success && (
              <div className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-emerald-50 border border-emerald-200 animate-fade-in">
                <CheckCircle2 size={15} className="shrink-0 text-emerald-600 mt-0.5" />
                <p className="text-xs font-semibold text-emerald-800">{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {/* Inputs OTP de 6 dígitos OSCUROS */}
              <div className="flex justify-center gap-2 md:gap-2.5 mb-6" onPaste={handlePaste}>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => (refs.current[i] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={d}
                    onFocus={() => {
                      if (resendMessage) setResendMessage('');
                      if (error) setError('');
                    }}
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

              {/* Botón Verificar */}
              <button
                type="submit"
                id="btn-verify-mfa"
                disabled={loading || otp.length !== 6 || !!success}
                className="w-full py-3.5 flex items-center justify-center gap-2 rounded-full text-white text-sm font-bold bg-[#8C6D46] hover:bg-[#6E5430] shadow-md shadow-[#8C6D46]/25 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    <span>Verificando código...</span>
                  </>
                ) : (
                  <>
                    <span>Confirmar e Ingresar</span>
                    <ArrowRight size={16} strokeWidth={2.5} />
                  </>
                )}
              </button>
            </form>

            {/* Sección de Reenvío */}
            <div className="mt-6 pt-5 border-t border-stone-200/80 flex flex-col items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-[#524941] font-medium">
                <span>¿No recibiste el correo?</span>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || resending || loading || !!success}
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
                onClick={() => { logout(); navigate('/admin/login'); }}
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

export default MfaVerifyPage;
