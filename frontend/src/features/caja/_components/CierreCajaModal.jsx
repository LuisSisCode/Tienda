import React, { useState, useMemo, useRef } from 'react';
import { Lock, AlertCircle, CheckCircle2, X } from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import api from '../../../services/http/api';
import { useNotifications } from '../../../context/NotificationsContext';
import { useAuth } from '../../../context/AuthContext';
import cajaCerradaImg from '../../../assets/caja-cerrada.png';

const fmt = (n) => Number(n ?? 0).toFixed(2);

const CierreCajaModal = ({ isOpen, onClose, cajaResumen, onSuccess }) => {
  const { user } = useAuth();
  const { pushInstantNotification } = useNotifications();
  const [montoContado, setMontoContado] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showDescuadreConfirm, setShowDescuadreConfirm] = useState(false);
  // Mejora-1: guard de doble submit — impide que un doble clic o lag de red
  // dispare dos requests de cierre antes de que loading cambie a true
  const submittingRef = useRef(false);

  const montoEsperado = useMemo(() => {
    return Number(cajaResumen?.resumen?.monto_esperado_efectivo ?? 0);
  }, [cajaResumen]);

  const numContado = parseFloat(montoContado) || 0;
  const diferencia = Math.round((numContado - montoEsperado) * 100) / 100;

  const ejecutarCierre = async () => {
    // Mejora-1: evitar doble submit por doble clic o reintento de red
    if (submittingRef.current) return;
    submittingRef.current = true;

    try {
      setLoading(true);
      setError(null);
      const res = await api.ventas.caja.cerrar({
        monto_cierre: numContado,
        observaciones: observaciones.trim() || undefined,
      });

      const cerradaData = res.data?.data ?? res.data;
      const cerradaId = cerradaData?.id_caja || cerradaData?.id || cajaResumen?.caja?.id_caja || cajaResumen?.caja?.id;
      const nombreUsuario = user?.nombre_completo || user?.nombre || user?.correo || 'Un usuario';
      // BAJO-3C: comparar umbral centesimal en vez de float exacto
      // (diferencia ya pasa por Math.round *100/100, pero >= 0.01 es más robusto)
      const tieneDescuadre = Math.abs(diferencia) >= 0.01;

      const tipoDescuadre = diferencia < 0 ? 'FALTANTE' : 'SOBRANTE';
      const absDiff = Math.abs(diferencia).toFixed(2);
      const diffTexto = tieneDescuadre 
        ? `⚠️ ${tipoDescuadre} de Bs ${absDiff}` 
        : 'Cuadre exacto (sin diferencia)';

      pushInstantNotification({
        type: tieneDescuadre ? 'caja_alert' : 'caja_closure',
        category: 'caja',
        title: tieneDescuadre 
          ? `🚨 ALERTA DE DESCUADRE: Cierre de Caja (${tipoDescuadre} Bs ${absDiff})`
          : `Cierre de Caja Finalizado (Bs ${fmt(numContado)})`,
        message: tieneDescuadre
          ? `⚠️ ATENCIÓN ADMIN: El usuario ${nombreUsuario} cerró caja con un ${tipoDescuadre} de Bs ${absDiff}. (Contado: Bs ${fmt(numContado)} vs Esperado: Bs ${fmt(montoEsperado)}).`
          : `El usuario ${nombreUsuario} realizó el cierre y arqueo de caja por Bs ${fmt(numContado)} (${diffTexto}).`,
        badgeColor: tieneDescuadre ? 'rose' : 'purple',
        link: cerradaId ? `/admin/caja?tab=historial&cajaId=${cerradaId}` : '/admin/caja?tab=historial',
        meta: { monto: numContado, diferencia, usuario: nombreUsuario, tieneDescuadre, cajaId: cerradaId }
      });

      if (onSuccess) onSuccess(res.data?.data ?? res.data);
      setShowDescuadreConfirm(false);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Error al cerrar la caja. Intentá nuevamente.');
      setShowDescuadreConfirm(false);
    } finally {
      setLoading(false);
      // Liberar el guard DESPUÉS de que loading vuelva a false
      submittingRef.current = false;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (montoContado === '' || isNaN(numContado) || numContado < 0) {
      setError('Debés ingresar el monto total de efectivo contado en caja.');
      return;
    }

    // BAJO-2: solo mostrar pantalla de confirmación si el descuadre supera Bs 1
    // (evita confirmaciones innecesarias por diferencias de centavos por redondeo)
    const descuadreSignificativo = Math.abs(diferencia) > 1;

    if (descuadreSignificativo && (!observaciones || observaciones.trim().length < 5)) {
      setError('Existe un descuadre en caja (faltante o sobrante). Por favor ingresá un comentario detallado explicando el motivo.');
      return;
    }

    if (descuadreSignificativo && !showDescuadreConfirm) {
      setShowDescuadreConfirm(true);
      return;
    }

    await ejecutarCierre();
  };

  const modalHeader = (
    <div className="bg-white px-6 py-4.5 border-b border-neutral-100 flex items-center justify-between rounded-t-3xl">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-red-50 border border-red-100 rounded-xl p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
          <img src={cajaCerradaImg} alt="Cierre de caja" className="w-full h-full object-contain" />
        </div>
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-neutral-900">Cierre de Caja y Arqueo</h2>
          <p className="text-xs text-neutral-400 font-medium">Finalizá el turno y verificá el dinero contado</p>
        </div>
      </div>
      <button
        onClick={onClose}
        className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
      >
        <X size={18} />
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      header={modalHeader}
    >
      {showDescuadreConfirm ? (
        <div className="space-y-4 p-2 text-center">
          <div className="w-16 h-16 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center p-2.5 mx-auto">
            <img src={cajaCerradaImg} alt="Alerta de descuadre" className="w-full h-full object-contain" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-black text-neutral-900">
              ¿Confirmar cierre con {diferencia < 0 ? 'Faltante' : 'Sobrante'} de Bs {Math.abs(diferencia).toFixed(2)}?
            </h3>
            <p className="text-xs text-neutral-500 max-w-sm mx-auto">
              Se registrará una alerta de auditoría por descuadre financiero. Verificá que el motivo esté debidamente justificado en las observaciones.
            </p>
          </div>

          <div className="bg-neutral-50 p-3 rounded-xl border border-neutral-200 text-xs text-left">
            <div className="font-bold text-neutral-700 mb-1">Motivo / Observación:</div>
            <p className="text-neutral-600 italic">{observaciones}</p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowDescuadreConfirm(false)}
              className="px-4 py-2 text-xs font-bold text-neutral-600 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
            >
              Revisar Monto
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={ejecutarCierre}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
            >
              {loading ? 'Cerrando...' : 'Sí, Confirmar Cierre'}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs font-semibold animate-shake">
              <AlertCircle size={16} className="shrink-0 text-rose-500 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Resumen previo - White Card Layout */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-neutral-50/80 p-3.5 rounded-2xl border border-neutral-200/80">
            <div className="bg-white p-2.5 rounded-xl border border-neutral-200/60 shadow-2xs">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Base Inicial</span>
              <span className="text-sm font-extrabold text-neutral-900">
                Bs {fmt(cajaResumen?.resumen?.monto_apertura)}
              </span>
              <span className="text-[9px] text-neutral-400 block mt-0.5">Fondo cambios</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-neutral-200/60 shadow-2xs">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Ventas Efectivo</span>
              <span className="text-sm font-extrabold text-neutral-900">
                +Bs {fmt(cajaResumen?.resumen?.ventas_efectivo)}
              </span>
              <span className="text-[9px] text-emerald-600 font-bold block mt-0.5">{cajaResumen?.resumen?.cantidad_ventas_efectivo ?? 0} ventas ef.</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-neutral-200/60 shadow-2xs">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Alquileres Efectivo</span>
              <span className="text-sm font-extrabold text-neutral-900">
                +Bs {fmt(cajaResumen?.resumen?.alquileres_efectivo)}
              </span>
              <span className="text-[9px] text-purple-600 font-bold block mt-0.5">{cajaResumen?.resumen?.cantidad_alquileres_efectivo ?? 0} contratos ef.</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-neutral-200/60 shadow-2xs">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Garantías</span>
              <span className="text-sm font-extrabold text-neutral-900">
                +Bs {fmt(cajaResumen?.resumen?.garantias_recibidas ?? cajaResumen?.resumen?.entradas_efectivo)}
              </span>
              <span className="text-[9px] text-teal-600 font-bold block mt-0.5">Custodia</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-neutral-200/60 shadow-2xs">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Retiros</span>
              <span className="text-sm font-extrabold text-neutral-900">
                -Bs {fmt(cajaResumen?.resumen?.salidas_manuales ?? cajaResumen?.resumen?.salidas_efectivo)}
              </span>
              <span className="text-[9px] text-rose-600 font-bold block mt-0.5">Egresos</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border-2 border-[#E31E24]/30 shadow-2xs text-right flex flex-col justify-between">
              <span className="text-[9px] font-extrabold text-[#E31E24] uppercase tracking-wider block">Esperado en Gaveta</span>
              <span className="text-base font-black text-neutral-900">
                Bs {fmt(montoEsperado)}
              </span>
              <span className="text-[9px] text-[#E31E24] font-bold block">Físico a contar</span>
            </div>
          </div>

          {/* Campo Monto Físico Contado */}
          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
              Efectivo Físico Contado <span className="text-[#E31E24]">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-neutral-400">Bs</span>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={montoContado}
                onChange={(e) => setMontoContado(e.target.value)}
                placeholder="0.00"
                className="w-full pl-10 pr-4 py-3 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-lg font-black text-neutral-900 focus:outline-none transition-all"
                autoFocus
              />
            </div>
          </div>

          {/* Resultado de Descuadre en tiempo real */}
          {montoContado !== '' && (
            <div className={`p-3.5 rounded-xl border flex items-center justify-between text-xs transition-all ${
              diferencia === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : diferencia < 0
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className={diferencia === 0 ? 'text-emerald-600' : diferencia < 0 ? 'text-rose-600' : 'text-blue-600'} />
                <span className="font-bold">
                  {diferencia === 0
                    ? '¡Cuadre perfecto! Sin diferencia.'
                    : diferencia < 0
                    ? `Faltante de dinero en caja:`
                    : `Sobrante de dinero en caja:`}
                </span>
              </div>
              <span className="font-black text-sm">
                Bs {Math.abs(diferencia).toFixed(2)}
              </span>
            </div>
          )}

          {/* Observaciones */}
          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
              Observaciones del Cierre {diferencia !== 0 && <span className="text-[#E31E24]">* (Requerido por descuadre)</span>}
            </label>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder={diferencia !== 0 ? 'Explicación detallada del descuadre...' : 'Comentarios opcionales sobre el turno...'}
              className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-xs font-medium text-neutral-800 focus:outline-none transition-all resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-neutral-200 text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-black tracking-wide shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Lock size={14} />
                  Confirmar y Cerrar Caja
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default CierreCajaModal;
