import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle, CheckCircle2, ShieldCheck, Smartphone, Copy, Eye, EyeOff, ArrowRight } from 'lucide-react';

/* ─── MfaRegisterPage ───────────────────────────────────────── */
const MfaRegisterPage = () => {
  const [mfaData, setMfaData]     = useState(null); // { secret, qr_code_url }
  const [otp, setOtp]             = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [copied, setCopied]       = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const [loadingConfirm, setLoadingConfirm] = useState(false);
  const [step, setStep]           = useState(1); // 1: mostrar QR, 2: confirmar OTP

  const { getRegisterMfaData, confirmMfaRegistration, logout } = useAuth();
  const navigate = useNavigate();

  // Cargar datos de MFA al montar
  useEffect(() => {
    const loadMfa = async () => {
      try {
        const res = await getRegisterMfaData();
        if (res.success) {
          setMfaData({ secret: res.secret, qr_code_url: res.qr_code_url });
        } else {
          setError(res.message || 'Error al obtener datos de configuración MFA.');
        }
      } catch {
        setError('No se pudo cargar la configuración de MFA. Intente de nuevo.');
      } finally {
        setLoadingData(false);
      }
    };
    loadMfa();
  }, []);

  const handleCopy = () => {
    if (mfaData?.secret) {
      navigator.clipboard.writeText(mfaData.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');

    if (otp.length !== 6 || !/^\d{6}$/.test(otp)) {
      setError('El código OTP debe ser de 6 dígitos numéricos.');
      return;
    }

    setLoadingConfirm(true);
    try {
      const res = await confirmMfaRegistration(otp);
      if (res.success) {
        setSuccess('MFA activado exitosamente. Redirigiendo...');
        setTimeout(() => navigate('/admin/dashboard'), 2000);
      } else {
        setError(res.message || 'Código incorrecto. Intente nuevamente.');
        setOtp('');
      }
    } catch {
      setError('Error inesperado. Intente de nuevo.');
    } finally {
      setLoadingConfirm(false);
    }
  };

  // ── Skeleton de carga ──
  if (loadingData) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#0f0f0f]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-2 border-[#E31E27]/30 border-t-[#E31E27] animate-spin" />
          <p className="text-neutral-400 text-xs font-semibold">Cargando configuración MFA...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#0f0f0f] relative overflow-hidden">

      {/* Fondo */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #E31E27 0%, transparent 70%)' }} />
        <div className="absolute -bottom-20 -right-20 w-[350px] h-[350px] rounded-full opacity-15"
          style={{ background: 'radial-gradient(circle, #8B0000 0%, transparent 70%)' }} />
      </div>

      <div className="relative z-10 w-full max-w-[500px] mx-4 animate-fade-in">
        <div
          className="bg-white rounded-[24px] overflow-hidden"
          style={{ boxShadow: '0 32px 80px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.06)' }}
        >

          {/* Header */}
          <div className="px-8 pt-8 pb-7 relative overflow-hidden"
            style={{ background: 'linear-gradient(135deg, #E31E27 0%, #8B0000 100%)' }}>
            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-black/15 pointer-events-none" />
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center border border-white/20">
                  <ShieldCheck size={18} className="text-white" />
                </div>
                <div>
                  <h1 className="text-white font-black text-base leading-none">Configurar Autenticador</h1>
                  <p className="text-white/60 text-[10px] font-medium mt-0.5">Verificación en dos pasos (2FA)</p>
                </div>
              </div>
              {/* Stepper */}
              <div className="flex items-center gap-2 mt-1">
                {[1, 2].map((s) => (
                  <React.Fragment key={s}>
                    <div className={`flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-black transition-all ${step >= s ? 'bg-white text-[#E31E27]' : 'bg-white/20 text-white/60'}`}>{s}</div>
                    {s < 2 && <div className={`flex-1 h-px transition-all ${step > s ? 'bg-white' : 'bg-white/20'}`} />}
                  </React.Fragment>
                ))}
                <span className="ml-2 text-white/60 text-[9px] font-semibold">
                  {step === 1 ? 'Escanear QR' : 'Confirmar código'}
                </span>
              </div>
            </div>
          </div>

          {/* Cuerpo */}
          <div className="px-8 py-7">

            {/* Error global */}
            {error && !mfaData && (
              <div className="flex items-start gap-2 px-3.5 py-3 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                <AlertCircle size={13} className="shrink-0 text-rose-500 mt-0.5" />
                <p className="text-[11px] font-semibold text-rose-600">{error}</p>
              </div>
            )}

            {mfaData && (
              <>
                {/* PASO 1: Mostrar QR */}
                {step === 1 && (
                  <div className="animate-fade-in-up">
                    <p className="text-xs text-neutral-500 font-medium mb-5 leading-relaxed">
                      Escanea el código QR con tu aplicación autenticadora (<strong>Google Authenticator</strong> o <strong>Authy</strong>).
                    </p>

                    {/* QR Code */}
                    <div className="flex justify-center mb-5">
                      <div className="p-3 border-2 border-neutral-100 rounded-2xl bg-white shadow-inner">
                        <img
                          src={mfaData.qr_code_url}
                          alt="QR Code MFA"
                          className="w-40 h-40 rounded-lg"
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                      </div>
                    </div>

                    {/* Código manual */}
                    <div className="mb-6">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1.5">
                        O ingresa el código manual:
                      </p>
                      <div className="flex items-center gap-2 p-3 bg-neutral-50 border border-neutral-200 rounded-xl">
                        <Smartphone size={14} className="text-neutral-400 shrink-0" />
                        <code className={`flex-1 text-xs font-mono text-neutral-700 tracking-widest select-all ${!showSecret ? 'blur-sm select-none' : ''}`}>
                          {mfaData.secret}
                        </code>
                        <button type="button" onClick={() => setShowSecret(!showSecret)}
                          className="text-neutral-300 hover:text-neutral-500 transition-colors cursor-pointer shrink-0">
                          {showSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button type="button" onClick={handleCopy}
                          className="text-neutral-300 hover:text-[#E31E27] transition-colors cursor-pointer shrink-0">
                          <Copy size={13} />
                        </button>
                        {copied && <span className="text-[9px] text-emerald-500 font-bold">¡Copiado!</span>}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="w-full py-3 flex items-center justify-center gap-2 rounded-xl text-white text-sm font-bold tracking-wide cursor-pointer active:scale-[0.98] transition-all"
                      style={{ background: 'linear-gradient(135deg, #E31E27 0%, #B2151B 100%)', boxShadow: '0 4px 20px rgba(227,30,39,0.3)' }}
                    >
                      <span>Ya lo escaneé</span><ArrowRight size={15} strokeWidth={2.5} />
                    </button>
                  </div>
                )}

                {/* PASO 2: Ingresar OTP */}
                {step === 2 && (
                  <div className="animate-fade-in-up">
                    <p className="text-xs text-neutral-500 font-medium mb-5 leading-relaxed">
                      Ingresa el código de <strong>6 dígitos</strong> que aparece en tu aplicación autenticadora para confirmar la configuración.
                    </p>

                    {error && (
                      <div key={error} className="mb-4 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 animate-shake">
                        <AlertCircle size={13} className="shrink-0 text-rose-500 mt-0.5" />
                        <p className="text-[11px] font-semibold text-rose-600">{error}</p>
                      </div>
                    )}

                    {success && (
                      <div className="mb-4 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <CheckCircle2 size={13} className="shrink-0 text-emerald-500 mt-0.5" />
                        <p className="text-[11px] font-semibold text-emerald-700">{success}</p>
                      </div>
                    )}

                    <form onSubmit={handleConfirm} className="space-y-4" noValidate>
                      <div className="flex flex-col gap-1">
                        <label htmlFor="otp-confirm" className="text-[10px] font-bold text-neutral-400 tracking-[0.12em] uppercase">
                          Código OTP
                        </label>
                        <input
                          id="otp-confirm"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          autoComplete="one-time-code"
                          className="w-full text-center text-2xl font-black tracking-[0.5em] py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none transition-all focus:bg-white focus:border-[#E31E27] focus:ring-3 focus:ring-[#E31E27]/10 text-neutral-800 placeholder:tracking-normal placeholder:text-sm placeholder:font-normal placeholder:text-neutral-300"
                        />
                      </div>

                      <div className="flex gap-3">
                        <button type="button" onClick={() => { setStep(1); setOtp(''); setError(''); }}
                          className="flex-1 py-2.5 rounded-xl border border-neutral-200 text-neutral-500 text-sm font-semibold hover:bg-neutral-50 transition-all cursor-pointer">
                          Atrás
                        </button>
                        <button
                          type="submit"
                          id="btn-confirm-mfa"
                          disabled={loadingConfirm || otp.length !== 6 || !!success}
                          className="flex-1 py-2.5 flex items-center justify-center gap-2 rounded-xl text-white text-sm font-bold cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                          style={{ background: 'linear-gradient(135deg, #E31E27 0%, #B2151B 100%)', boxShadow: '0 4px 16px rgba(227,30,39,0.3)' }}
                        >
                          {loadingConfirm ? (
                            <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                          ) : 'Confirmar'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}

            <div className="mt-5 text-center">
              <button onClick={() => { logout(); navigate('/admin/login'); }}
                className="text-[10px] text-neutral-300 hover:text-neutral-500 font-semibold transition-colors cursor-pointer underline underline-offset-2">
                Cancelar y volver al login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MfaRegisterPage;
