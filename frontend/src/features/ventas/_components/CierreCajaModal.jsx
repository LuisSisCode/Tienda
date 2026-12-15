import React, { useState } from 'react';
import { Lock, AlertCircle, Loader2, X, Calculator, ArrowUpRight, ArrowDownRight, Wallet } from 'lucide-react';
import finanzasService from '../../../services/modules/finanzas.service';
import { useNotifications } from '../../../context/NotificationsContext';
import { useAuth } from '../../../context/AuthContext';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;

const CierreCajaModal = ({ isOpen, onClose, cajaData, onSuccess }) => {
  const { user } = useAuth();
  const { pushInstantNotification } = useNotifications();
  const [montoContado, setMontoContado] = useState('');
  const [observaciones, setObs]         = useState('');
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState(null);
  const [showDescuadreConfirm, setShowDescuadreConfirm] = useState(false);

  if (!isOpen || !cajaData) return null;

  const resumen = cajaData?.resumen || {};
  const caja = cajaData?.caja || cajaData;
  const montoInicial = Number(resumen.monto_apertura ?? caja.monto_apertura ?? 0);
  const ventasEfectivo = Number(resumen.ventas_efectivo ?? 0);
  const alquileresEfectivo = Number(resumen.alquileres_efectivo ?? 0);
  const entradasManuales = Number(resumen.entradas_efectivo ?? 0);
  const salidasManuales = Number(resumen.salidas_efectivo ?? 0);

  const totalIngresos = Number(cajaData.total_ingresos ?? (ventasEfectivo + alquileresEfectivo + entradasManuales));
  const totalEgresos  = Number(cajaData.total_egresos ?? salidasManuales);
  const montoEsperado = Number(
    resumen.monto_esperado_efectivo ?? 
    cajaData.monto_esperado ?? 
    (montoInicial + totalIngresos - totalEgresos)
  );

  const montoContadoNum = parseFloat(montoContado) || 0;
  const tieneIngreso = montoContado.trim() !== '';
  const diferencia = tieneIngreso ? Math.round((montoContadoNum - montoEsperado) * 100) / 100 : 0;

  const ejecutarCierre = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await finanzasService.cajas.cerrar({
        monto_cierre: montoContadoNum,
        observaciones: observaciones.trim() || undefined,
      });

      const cerradaData = res?.data?.data ?? res?.data;
      const cerradaId = cerradaData?.id_caja || cerradaData?.id || caja?.id || caja?.id_caja;
      const nombreUsuario = user?.nombre_completo || user?.nombre || user?.correo || 'Un usuario';
      const tieneDescuadre = diferencia !== 0;
      const tipoDescuadre = diferencia < 0 ? 'FALTANTE' : 'SOBRANTE';
      const absDiff = Math.abs(diferencia).toFixed(2);
      const diffTexto = tieneDescuadre 
        ? `⚠️ ${tipoDescuadre} de Bs ${absDiff}` 
        : 'Cuadre exacto (sin diferencia)';

      pushInstantNotification({
        type: tieneDescuadre ? 'caja_alert' : 'caja_closure',
        category: 'caja',
        title: tieneDescuadre 
          ? `🚨 ALERTA DE DESCUADRE: Cierre Turno #${cerradaId || ''} (${tipoDescuadre} Bs ${absDiff})`
          : `Cierre de Caja Turno #${cerradaId || ''} (${fmt(montoContadoNum)})`,
        message: tieneDescuadre
          ? `⚠️ ATENCIÓN ADMIN: El usuario ${nombreUsuario} cerró caja registrando un ${tipoDescuadre} de Bs ${absDiff}. (Contado: ${fmt(montoContadoNum)} vs Esperado: ${fmt(montoEsperado)}).`
          : `El usuario ${nombreUsuario} realizó el cierre y arqueo de caja por ${fmt(montoContadoNum)} (${diffTexto}).`,
        badgeColor: tieneDescuadre ? 'rose' : 'purple',
        link: cerradaId ? `/admin/caja?tab=historial&cajaId=${cerradaId}` : '/admin/caja?tab=historial',
        meta: { monto: montoContadoNum, diferencia, usuario: nombreUsuario, tieneDescuadre, cajaId: cerradaId }
      });

      setShowDescuadreConfirm(false);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Error al cerrar la caja.');
      setShowDescuadreConfirm(false);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!tieneIngreso || isNaN(montoContadoNum) || montoContadoNum < 0) {
      setError('Ingresá el monto de efectivo contado en caja.');
      return;
    }

    if (diferencia !== 0 && (!observaciones || observaciones.trim().length < 5)) {
      setError('Existe un descuadre en caja (faltante o sobrante). Por favor ingresá un comentario detallado explicando el motivo.');
      return;
    }

    if (diferencia !== 0 && !showDescuadreConfirm) {
      setShowDescuadreConfirm(true);
      return;
    }

    await ejecutarCierre();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-neutral-100 relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-neutral-600 transition-all cursor-pointer"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600">
            <Lock size={24} />
          </div>
          <div>
            <h2 className="text-lg font-black text-neutral-800">Cierre de Caja Turno #{cajaData.id ?? cajaData.id_caja}</h2>
            <p className="text-xs text-neutral-500">Resumen del turno y cuadre de efectivo en física</p>
          </div>
        </div>

        {/* Summary Card */}
        <div className="bg-neutral-50 border border-neutral-200/80 rounded-2xl p-4 mb-5 space-y-3">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-neutral-200/60">
            <span className="text-neutral-500 font-medium">Monto Inicial de Apertura</span>
            <span className="font-extrabold text-neutral-800">{fmt(montoInicial)}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 uppercase">
                <ArrowUpRight size={12} />
                <span>Ingresos (+)</span>
              </div>
              <p className="text-sm font-black text-emerald-800 mt-0.5">{fmt(totalIngresos)}</p>
            </div>

            <div className="bg-rose-50/70 border border-rose-100 rounded-xl p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-rose-700 uppercase">
                <ArrowDownRight size={12} />
                <span>Egresos (-)</span>
              </div>
              <p className="text-sm font-black text-rose-800 mt-0.5">{fmt(totalEgresos)}</p>
            </div>
          </div>

          <div className="flex items-center justify-between text-sm pt-2 border-t border-neutral-200/60">
            <span className="font-bold text-neutral-700 flex items-center gap-1.5">
              <Wallet size={16} className="text-neutral-500" />
              Saldo Esperado en Sistema
            </span>
            <span className="font-black text-neutral-900 text-base">{fmt(montoEsperado)}</span>
          </div>
        </div>

        {showDescuadreConfirm ? (
          <div className="space-y-4 p-2 text-center">
            <div className="w-14 h-14 bg-amber-50 border border-amber-200 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
              <Lock size={28} />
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
                {loading ? <Loader2 size={14} className="animate-spin" /> : null}
                <span>{loading ? 'Cerrando...' : 'Sí, Confirmar Cierre'}</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1.5 flex items-center gap-1.5">
                <Calculator size={15} className="text-[#E31E24]" />
                Monto Contado en Físico (Efectivo) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={montoContado}
                onChange={(e) => setMontoContado(e.target.value)}
                placeholder="0.00"
                required
                autoFocus
                className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-base font-black text-neutral-800 focus:outline-none focus:ring-2 focus:ring-[#E31E24]/30 focus:border-[#E31E24]"
              />
            </div>

            {/* Difference indicator */}
            {tieneIngreso && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all ${
                  diferencia === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : diferencia > 0
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <span>{diferencia === 0 ? 'Cuadre perfecto' : diferencia > 0 ? 'Sobrante en caja' : 'Faltante / Descuadre'}</span>
                <span className="font-black text-sm">
                  {diferencia > 0 ? `+${fmt(diferencia)}` : fmt(diferencia)}
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                Observaciones del Cierre {diferencia !== 0 && <span className="text-[#E31E24]">* (Requerido por descuadre)</span>}
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObs(e.target.value)}
                placeholder={diferencia !== 0 ? 'Explicación detallada del descuadre...' : 'Ej: Cierre de turno tarde completo'}
                className="w-full border border-neutral-200 rounded-xl px-4 py-2.5 text-sm text-neutral-700 focus:outline-none focus:ring-2 focus:ring-[#E31E24]/30 focus:border-[#E31E24]"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 px-4 rounded-xl border border-neutral-200 text-neutral-600 font-bold text-xs hover:bg-neutral-50 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold text-xs shadow-md shadow-amber-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                <span>{loading ? 'Cerrando...' : 'Confirmar Cierre'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default CierreCajaModal;
