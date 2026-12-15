import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/http/api';
import Button from '../../shared/ui/Button';
import Card from '../../shared/ui/Card';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { 
  User, 
  Lock, 
  Mail, 
  Shield, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  Laptop, 
  Smartphone, 
  Trash2, 
  ShieldCheck, 
  RefreshCw,
  Globe,
  Sparkles
} from 'lucide-react';
import { generateSecurePassword } from '../../shared/utils/passwordGenerator';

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
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${i < passed ? color : 'bg-neutral-200'}`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-neutral-400">
          Fortaleza: <strong className={passed >= 4 ? 'text-emerald-500 font-bold' : passed >= 3 ? 'text-yellow-500 font-bold' : 'text-red-500 font-bold'}>{strength}</strong>
        </span>
        <span className="text-neutral-400">{passed} de 5 requisitos cumplidos</span>
      </div>
    </div>
  );
};

const ProfilePage = () => {
  const { user, changePassword } = useAuth();
  const [passwordActual, setPasswordActual] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  
  const [showActual, setShowActual] = useState(false);
  const [showNueva, setShowNueva] = useState(false);
  const [showConfirmar, setShowConfirmar] = useState(false);

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // ── Estado de Dispositivos Confiables ──
  const [dispositivos, setDispositivos] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [deviceError, setDeviceError] = useState('');
  const [deviceSuccess, setDeviceSuccess] = useState('');
  const [revokingId, setRevokingId] = useState(null);

  const isAdmin = user?.roles?.some(r => typeof r === 'string' && r.toLowerCase() === 'administrador');

  const fetchDispositivos = useCallback(async () => {
    setLoadingDevices(true);
    setDeviceError('');
    try {
      const res = await api.auth.dispositivosConfiables.list();
      if (res.data.success) {
        setDispositivos(res.data.data || []);
      }
    } catch {
      setDeviceError('No se pudieron cargar los dispositivos de confianza.');
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    fetchDispositivos();
  }, [fetchDispositivos]);

  const handleRevokeDevice = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas revocar este dispositivo? Deberás ingresar un código OTP la próxima vez que inicies sesión en él.')) {
      return;
    }

    setRevokingId(id);
    setDeviceError('');
    setDeviceSuccess('');
    try {
      const res = await api.auth.dispositivosConfiables.revoke(id);
      if (res.data.success) {
        setDeviceSuccess('Dispositivo revocado con éxito.');
        await fetchDispositivos();
      } else {
        setDeviceError(res.data.message || 'No se pudo revocar el dispositivo.');
      }
    } catch {
      setDeviceError('Error al intentar revocar el dispositivo.');
    } finally {
      setRevokingId(null);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!passwordActual || passwordActual.trim() === '') {
      setError('Por favor ingresá tu contraseña actual.');
      return;
    }

    if (nuevaPassword.length < 12) {
      setError('La nueva contraseña debe tener al menos 12 caracteres.');
      return;
    }

    if (!/[A-Z]/.test(nuevaPassword) || !/[a-z]/.test(nuevaPassword) || !/[0-9]/.test(nuevaPassword) || !/[^A-Za-z0-9]/.test(nuevaPassword)) {
      setError('La nueva contraseña debe incluir al menos una mayúscula, una minúscula, un número y un carácter especial.');
      return;
    }

    if (nuevaPassword === passwordActual) {
      setError('La nueva contraseña no puede ser idéntica a la contraseña actual.');
      return;
    }

    if (nuevaPassword !== confirmarPassword) {
      setError('La confirmación de la contraseña no coincide con la nueva contraseña.');
      return;
    }

    setLoading(true);
    try {
      const res = await changePassword(nuevaPassword, passwordActual);
      if (res.success) {
        setSuccess(res.message || '¡Contraseña actualizada con éxito!');
        setPasswordActual('');
        setNuevaPassword('');
        setConfirmarPassword('');
        // Al cambiar contraseña el backend revoca otros dispositivos, refrescamos la lista
        fetchDispositivos();
      } else {
        const errorDetail = res.errors?.contrasena_actual?.[0] 
          || res.errors?.nueva_contrasena?.[0] 
          || res.message 
          || 'Error al actualizar la contraseña.';
        setError(errorDetail);
      }
    } catch {
      setError('Error inesperado al intentar cambiar la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  const formatDeviceName = (userAgent) => {
    if (!userAgent) return 'Navegador Web';
    const ua = userAgent.toLowerCase();
    if (ua.includes('iphone') || ua.includes('ipad')) return 'Safari en iOS';
    if (ua.includes('android')) return 'Navegador en Android';
    if (ua.includes('chrome')) return 'Google Chrome';
    if (ua.includes('firefox')) return 'Mozilla Firefox';
    if (ua.includes('safari')) return 'Apple Safari';
    if (ua.includes('edge')) return 'Microsoft Edge';
    return userAgent.slice(0, 40);
  };

  const isMobile = (userAgent) => {
    if (!userAgent) return false;
    const ua = userAgent.toLowerCase();
    return ua.includes('mobile') || ua.includes('android') || ua.includes('iphone') || ua.includes('ipad');
  };

  return (
    <div className="space-y-6 font-sans select-none animate-fade-in pb-12">
      <SectionHeader
        title="Mi Perfil"
        subtitle="Verifique sus datos personales y configure la seguridad de su cuenta."
        icon={User}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Perfil' }
        ]}
      />

      {/* Card Principal: Datos de Perfil y Cambio de Clave */}
      <Card className="p-6 md:p-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-neutral-200/80">
          {/* Columna Izquierda: Información de Perfil */}
          <div className="md:col-span-1 flex flex-col items-center text-center pr-0 md:pr-6 space-y-4">
            <div className="w-24 h-24 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-black text-3xl shadow-inner">
              {user?.nombre?.charAt(0) || 'U'}
            </div>
            <div>
              <h2 className="text-base font-black text-neutral-800 uppercase tracking-wide">
                {user?.nombre_completo || 'Usuario de Caja'}
              </h2>
              <p className="text-[10px] font-bold text-neutral-400 mt-1 uppercase tracking-wider">
                {isAdmin ? 'Dueña (Administradora)' : user?.cargo || 'Encargado de Caja'}
              </p>
            </div>

            <div className="w-full border-t border-neutral-100 pt-4 space-y-3.5 text-left text-xs font-semibold text-neutral-600">
              <div className="flex items-center space-x-2.5">
                <Mail size={14} className="text-neutral-400 shrink-0" />
                <span className="truncate">{user?.correo || 'correo@americangiana.com'}</span>
              </div>
              <div className="flex items-center space-x-2.5">
                <Shield size={14} className="text-neutral-400 shrink-0" />
                <span>Rol: <strong className="text-neutral-800">{isAdmin ? 'Administrador' : 'Encargado'}</strong></span>
              </div>
              <div className="flex items-center space-x-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Estado: <strong className="text-emerald-600 uppercase">Activo</strong></span>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Formulario de Cambiar Contraseña */}
          <div className="md:col-span-2 pt-6 md:pt-0 pl-0 md:pl-8 space-y-4">
            <div className="flex items-center space-x-2 border-b border-neutral-100 pb-3">
              <Lock size={16} className="text-primary" />
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wide">Cambiar Contraseña</h3>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center space-x-2 text-xs font-bold">
                <AlertCircle size={14} className="shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 flex items-center space-x-2 text-xs font-bold">
                <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-4">
              {/* Fila 1: Contraseña Actual */}
              <div className="flex flex-col space-y-1">
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
                  Contraseña Actual
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <Lock size={15} />
                  </div>
                  <input
                    type={showActual ? 'text' : 'password'}
                    value={passwordActual}
                    onChange={(e) => setPasswordActual(e.target.value)}
                    placeholder="Ingresá tu contraseña actual"
                    className="w-full pl-10 pr-10 py-2.5 border border-neutral-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-primary focus:bg-white bg-neutral-50"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowActual(!showActual)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showActual ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Fila 2: Nueva Contraseña */}
              <div className="flex flex-col space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
                    Nueva Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const pass = generateSecurePassword(14);
                      setNuevaPassword(pass);
                      setConfirmarPassword(pass);
                      setShowNueva(true);
                      setShowConfirmar(true);
                    }}
                    className="text-[10px] font-bold text-[#E31E24] hover:text-[#C6151B] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Sparkles size={11} />
                    <span>Sugerir clave segura</span>
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <Lock size={15} />
                  </div>
                  <input
                    type={showNueva ? 'text' : 'password'}
                    value={nuevaPassword}
                    onChange={(e) => setNuevaPassword(e.target.value)}
                    placeholder="Mín. 12 caracteres (mayúscula, minúscula, número y símbolo)"
                    className="w-full pl-10 pr-10 py-2.5 border border-neutral-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-primary focus:bg-white bg-neutral-50"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNueva(!showNueva)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showNueva ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <StrengthBar password={nuevaPassword} />
              </div>

              {/* Fila 3: Confirmar Contraseña */}
              <div className="flex flex-col space-y-1">
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
                  Confirmar Contraseña
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <Lock size={15} />
                  </div>
                  <input
                    type={showConfirmar ? 'text' : 'password'}
                    value={confirmarPassword}
                    onChange={(e) => setConfirmarPassword(e.target.value)}
                    placeholder="Repita la nueva contraseña"
                    className={`w-full pl-10 pr-10 py-2.5 border rounded-xl text-xs font-semibold focus:outline-none focus:bg-white bg-neutral-50 ${
                      confirmarPassword && nuevaPassword
                        ? confirmarPassword === nuevaPassword
                          ? 'border-emerald-400 focus:border-emerald-500'
                          : 'border-rose-300 focus:border-rose-500'
                        : 'border-neutral-300 focus:border-primary'
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmar(!showConfirmar)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showConfirmar ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {confirmarPassword && (
                  <p className={`text-[10px] font-bold mt-1 flex items-center gap-1 ${confirmarPassword === nuevaPassword ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {confirmarPassword === nuevaPassword ? (
                      <>
                        <CheckCircle2 size={12} />
                        <span>Las contraseñas coinciden perfectamente</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={12} />
                        <span>Las contraseñas no coinciden</span>
                      </>
                    )}
                  </p>
                )}
              </div>

              {/* Botón de envío */}
              <div className="flex justify-end pt-3 border-t border-neutral-100">
                <Button
                  type="submit"
                  disabled={loading || !passwordActual || !nuevaPassword || !confirmarPassword || nuevaPassword !== confirmarPassword}
                  className="bg-primary hover:bg-[#c2171c] text-white font-extrabold py-2.5 px-5 rounded-xl text-xs shadow-md shadow-primary/10 transition-all cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Guardando...' : 'Actualizar Contraseña'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Card>

      {/* Card Secundaria: Gestión de Dispositivos de Confianza */}
      <Card className="p-6 md:p-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wide">
                  Dispositivos de Confianza (Trusted Devices)
                </h3>
                <p className="text-[10px] font-medium text-neutral-400">
                  Navegadores autorizados para iniciar sesión directamente sin solicitar código OTP por correo (vigencia 90 días).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchDispositivos}
              disabled={loadingDevices}
              className="text-xs font-bold text-neutral-500 hover:text-neutral-800 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loadingDevices ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>

          {deviceError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center space-x-2 text-xs font-bold">
              <AlertCircle size={14} className="shrink-0 text-rose-500" />
              <span>{deviceError}</span>
            </div>
          )}

          {deviceSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 flex items-center space-x-2 text-xs font-bold">
              <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
              <span>{deviceSuccess}</span>
            </div>
          )}

          {loadingDevices ? (
            <div className="py-8 flex flex-col items-center justify-center text-neutral-400 gap-2">
              <RefreshCw size={20} className="animate-spin text-primary" />
              <p className="text-xs font-semibold">Cargando dispositivos autorizados...</p>
            </div>
          ) : dispositivos.length === 0 ? (
            <div className="py-8 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
              <ShieldCheck size={28} className="mx-auto text-neutral-300 mb-2" />
              <p className="text-xs font-bold text-neutral-600">No hay dispositivos de confianza registrados</p>
              <p className="text-[10px] text-neutral-400 mt-0.5">
                Al iniciar sesión y verificar tu código OTP, tu navegador quedará guardado automáticamente.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
              {dispositivos.map((dev) => {
                const DeviceIcon = isMobile(dev.user_agent) ? Smartphone : Laptop;

                return (
                  <div
                    key={dev.id_dispositivo}
                    className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                      dev.es_actual
                        ? 'bg-emerald-50/40 border-emerald-200 shadow-sm shadow-emerald-500/5'
                        : 'bg-neutral-50/80 border-neutral-200/80 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-start space-x-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        dev.es_actual 
                          ? 'bg-emerald-500 text-white border-emerald-600' 
                          : 'bg-white text-neutral-600 border-neutral-200'
                      }`}>
                        <DeviceIcon size={18} />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-bold text-neutral-800 truncate">
                            {formatDeviceName(dev.user_agent)}
                          </h4>
                          {dev.es_actual && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              ESTE DISPOSITIVO
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col gap-0.5 text-[10px] text-neutral-500 font-medium">
                          <span className="flex items-center gap-1">
                            <Globe size={11} className="text-neutral-400" />
                            IP: <strong>{dev.ip_registro || 'Desconocida'}</strong>
                          </span>
                          <span>
                            Último acceso:{' '}
                            <strong className="text-neutral-700">
                              {dev.last_used_at ? new Date(dev.last_used_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Reciente'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRevokeDevice(dev.id_dispositivo)}
                      disabled={revokingId === dev.id_dispositivo}
                      title="Revocar confianza de este dispositivo"
                      className="text-neutral-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      {revokingId === dev.id_dispositivo ? (
                        <RefreshCw size={15} className="animate-spin text-rose-500" />
                      ) : (
                        <Trash2 size={15} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default ProfilePage;
