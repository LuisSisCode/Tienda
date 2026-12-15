import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import CashRegisterIcon from '../../../shared/components/icons/CashRegisterIcon';
import Modal from '../../../shared/ui/Modal';
import api from '../../../services/http/api';
import { useNotifications } from '../../../context/NotificationsContext';
import { useAuth } from '../../../context/AuthContext';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;

const AbrirCajaModal = ({ isOpen, onClose, onSuccess }) => {
  const { user } = useAuth();
  const { pushInstantNotification } = useNotifications();
  const [montoApertura, setMontoApertura] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const montoNum = parseFloat(montoApertura);

    if (isNaN(montoNum) || montoNum < 0) {
      setError('Por favor ingresá un monto inicial válido (igual o mayor a 0).');
      return;
    }

    try {
      setLoading(true);
      const res = await api.ventas.caja.abrir({
        monto_apertura: montoNum,
        observaciones: observaciones.trim() || undefined,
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

      setMontoApertura('');
      setObservaciones('');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Error al aperturar la caja. Verificá que no exista otra abierta.');
    } finally {
      setLoading(false);
    }
  };

  const modalHeader = (
    <div className="bg-white px-6 py-4.5 border-b border-neutral-100 flex items-center justify-between rounded-t-3xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-red-50 border border-red-100 rounded-xl text-[#E31E24] shadow-2xs">
          <CashRegisterIcon size={20} />
        </div>
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-neutral-900">Apertura de Caja</h2>
          <p className="text-xs text-neutral-400 font-medium">Iniciá el turno de trabajo con el monto inicial</p>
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
      size="sm"
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      header={modalHeader}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs font-semibold animate-shake">
            <AlertCircle size={16} className="shrink-0 text-rose-500 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
            Monto Inicial de Apertura <span className="text-[#E31E24]">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-neutral-400">Bs</span>
            <input
              type="number"
              step="any"
              min="0"
              required
              value={montoApertura}
              onChange={(e) => setMontoApertura(e.target.value)}
              placeholder="0.00"
              className="w-full pl-10 pr-4 py-3 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-base font-black text-neutral-900 focus:outline-none transition-all"
              autoFocus
            />
          </div>
          <p className="text-[11px] text-neutral-400 mt-1">Efectivo físico inicial disponible en la gaveta.</p>
        </div>

        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
            Observaciones de Apertura
          </label>
          <textarea
            rows={3}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Ej: Turno mañana, billetes de cambio incluidos..."
            className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-xs font-medium text-neutral-800 focus:outline-none transition-all resize-none"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-neutral-200 text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#E31E24] hover:bg-[#c2171c] text-white text-xs font-black tracking-wide shadow-md shadow-[#E31E24]/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              'Abrir Caja'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default AbrirCajaModal;
