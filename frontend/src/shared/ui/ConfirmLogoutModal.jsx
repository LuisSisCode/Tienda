import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/http/api';
import { Lock, LogOut, Eye, EyeOff, X, Loader2, ShieldAlert } from 'lucide-react';

const ConfirmLogoutModal = ({ isOpen, onClose }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!password || password.trim() === '') {
      setError('Por favor ingresá tu contraseña actual.');
      return;
    }

    setLoading(true);

    try {
      // Verificar credencial con el backend usando el correo del usuario actual
      const correo = user?.correo || user?.email || 'admin@admin.com';
      const response = await api.auth.login(correo, password);

      if (response?.data && response.data.success === false) {
        setError(response.data.message || 'Contraseña incorrecta.');
        setLoading(false);
        return;
      }

      // Contraseña correcta -> Ejecutar logout y redirigir
      await logout();
      onClose();
      navigate('/admin/login');
    } catch (err) {
      const msg = err?.response?.data?.message || 'Contraseña incorrecta. Por favor verificala.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-neutral-900/70 backdrop-blur-sm animate-fade-in font-sans select-none">
      {/* Fondo clickeable para cancelar */}
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl border border-neutral-100 overflow-hidden z-[100000] p-6 animate-in zoom-in-95 duration-150">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1 text-neutral-400 hover:text-neutral-700 rounded-xl hover:bg-neutral-100 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Encabezado con Icono de Seguridad */}
        <div className="flex items-center space-x-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs">
            <LogOut size={22} />
          </div>
          <div>
            <h3 className="text-base font-black text-neutral-900 leading-tight">Confirmar Cierre de Sesión</h3>
            <p className="text-xs text-neutral-500 font-medium">Verificación de seguridad requerida</p>
          </div>
        </div>

        {/* Ficha del usuario actual en formato oscuro exacto al del diseño de la imagen */}
        <div className="flex items-center space-x-3 p-3 bg-[#1c1c1c] text-white rounded-2xl mb-4 border border-neutral-800 shadow-inner">
          <div className="w-9 h-9 rounded-xl bg-rose-600/25 border border-rose-500/40 flex items-center justify-center text-rose-500 font-black text-sm shrink-0">
            {user?.nombre_completo?.charAt(0) || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate leading-snug">{user?.nombre_completo || 'Admin Gianna'}</p>
            <p className="text-[10px] text-neutral-400 font-medium truncate mt-0.5 leading-snug">{user?.correo || 'admin@admin.com'}</p>
          </div>
        </div>

        <p className="text-xs text-neutral-600 leading-relaxed mb-4">
          Por motivos de seguridad, ingresá tu <strong>contraseña actual</strong> para confirmar que sos vos antes de finalizar tu sesión.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
              Contraseña Actual
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                <Lock size={16} />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresá tu contraseña"
                className="w-full pl-9 pr-10 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-900 placeholder:text-neutral-400 focus:bg-white focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 transition-all outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start space-x-2 animate-fade-in">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-neutral-200 text-xs font-bold text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer text-center"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-md shadow-rose-900/20 active:scale-[0.98] cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                <>
                  <LogOut size={15} />
                  <span>Cerrar Sesión</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmLogoutModal;
