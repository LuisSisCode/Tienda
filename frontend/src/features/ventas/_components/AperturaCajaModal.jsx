import React, { useState } from 'react';
import { KeyRound, AlertCircle, Loader2, X } from 'lucide-react';
import finanzasService from '../../../services/modules/finanzas.service';
import { useNotifications } from '../../../context/NotificationsContext';
import { useAuth } from '../../../context/AuthContext';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;

const AperturaCajaModal = ({ isOpen, onClose, onSuccess }) => {
  const { user } = useAuth();
  const { pushInstantNotification } = useNotifications();
  const [monto, setMonto]           = useState('');
  const [observaciones, setObs]     = useState('');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum < 0) {
      setError('Ingresá un monto inicial válido (puede ser 0).');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await finanzasService.cajas.abrir({
        monto_apertura: montoNum,
        observaciones: observaciones || undefined,
      });

      const cajaRes = res.data?.data ?? res.data;
      const nombreUsuario = user?.nombre_completo || user?.nombre || user?.correo || 'Un usuario';
      pushInstantNotification({
        type: 'caja_opening',
        category: 'caja',
        title: `Apertura de Caja Registrada (${fmt(montoNum)})`,
        message: `El usuario ${nombreUsuario} aperturó un nuevo turno de caja con un saldo inicial de ${fmt(montoNum)}.`,
        badgeColor: 'emerald',
        link: '/admin/caja?tab=turno',
        meta: { monto: montoNum, cajaId: cajaRes?.id_caja || cajaRes?.id, usuario: nombreUsuario }
      });

      onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Error al abrir la caja.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-neutral-100 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-neutral-600 transition-all cursor-pointer"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E31E24]/10 border border-[#E31E24]/20 flex items-center justify-center text-[#E31E24]">
            <KeyRound size={24} />
          </div>
          <div>
            <h2 className="text-lg font-black text-neutral-800">Apertura de Caja</h2>
            <p className="text-xs text-neutral-500">Ingresá el saldo inicial para iniciar la jornada de ventas</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5">
              Monto Inicial en Efectivo (Bs) *
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              required
              autoFocus
              className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-base font-black text-neutral-800 focus:outline-none focus:ring-2 focus:ring-[#E31E24]/30 focus:border-[#E31E24]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5">
              Observaciones (opcional)
            </label>
            <input
              type="text"
              value={observaciones}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Ej: Cambio inicial entregado por administración"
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
              className="flex-1 py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-[#c8181d] disabled:opacity-60 text-white font-extrabold text-xs shadow-md shadow-[#E31E24]/20 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
              <span>{loading ? 'Abriendo...' : 'Confirmar Apertura'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AperturaCajaModal;
