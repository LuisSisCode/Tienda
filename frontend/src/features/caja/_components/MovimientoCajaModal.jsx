import React, { useState } from 'react';
import { ArrowUpRight, ArrowDownLeft, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import api from '../../../services/http/api';

const MovimientoCajaModal = ({ isOpen, onClose, onSuccess, saldoDisponible = 0, tipoInicial = 'entrada' }) => {
  const [tipo, setTipo] = useState(tipoInicial); // 'entrada' | 'salida'
  const [monto, setMonto] = useState('');
  const [concepto, setConcepto] = useState('');
  const [comprobante, setComprobante] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  React.useEffect(() => {
    if (isOpen) {
      setTipo(tipoInicial);
      setError(null);
    }
  }, [isOpen, tipoInicial]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const montoNum = parseFloat(monto);

    if (isNaN(montoNum) || montoNum <= 0) {
      setError('Por favor ingresá un monto mayor a cero.');
      return;
    }

    if (tipo === 'salida' && montoNum > saldoDisponible) {
      setError(`Fondos insuficientes en efectivo. El saldo disponible es de Bs ${saldoDisponible.toFixed(2)}.`);
      return;
    }

    if (!concepto.trim() || concepto.trim().length < 3) {
      setError('Por favor especificá el motivo o concepto del movimiento (mínimo 3 caracteres).');
      return;
    }

    try {
      setLoading(true);
      await api.ventas.caja.registrarMovimiento({
        tipo,
        monto: montoNum,
        concepto: concepto.trim(),
        numero_comprobante: comprobante.trim() || undefined,
      });

      setMonto('');
      setConcepto('');
      setComprobante('');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo registrar el movimiento de caja.');
    } finally {
      setLoading(false);
    }
  };

  const modalHeader = (
    <div className="bg-white px-6 py-4.5 border-b border-neutral-100 flex items-center justify-between rounded-t-3xl">
      <div className="flex items-center gap-3">
        <div className={`p-2.5 rounded-xl border ${
          tipo === 'entrada'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
            : 'bg-rose-50 border-rose-200 text-rose-600'
        }`}>
          {tipo === 'entrada' ? <ArrowDownLeft size={20} strokeWidth={2.2} /> : <ArrowUpRight size={20} strokeWidth={2.2} />}
        </div>
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-neutral-900">
            {tipo === 'entrada' ? 'Ingreso Manual de Efectivo' : 'Retiro Manual de Efectivo'}
          </h2>
          <p className="text-xs text-neutral-400 font-medium">
            {tipo === 'entrada' ? 'Añadir dinero físico a la gaveta' : 'Registrar extracción de efectivo de gaveta'}
          </p>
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

        {/* Info Saldo Disponible */}
        <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 flex items-center justify-between text-xs">
          <span className="text-neutral-500 font-semibold">Saldo Disponible en Efectivo:</span>
          <span className="font-black text-neutral-900">Bs {saldoDisponible.toFixed(2)}</span>
        </div>

        {/* Monto */}
        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
            Monto {tipo === 'entrada' ? 'Ingresado' : 'Retirado'} <span className="text-[#E31E24]">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-neutral-400">Bs</span>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              className="w-full pl-10 pr-4 py-3 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-base font-black text-neutral-900 focus:outline-none transition-all"
              autoFocus
            />
          </div>
        </div>

        {/* Concepto */}
        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
            Concepto / Motivo <span className="text-[#E31E24]">*</span>
          </label>
          <input
            type="text"
            required
            value={concepto}
            onChange={(e) => setConcepto(e.target.value)}
            placeholder={tipo === 'entrada' ? 'Ej: Cambio de dinero, aporte inicial extra...' : 'Ej: Pago de flete, compra menor de insumos...'}
            className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-xs font-semibold text-neutral-900 focus:outline-none transition-all"
          />
        </div>

        {/* Comprobante Opcional */}
        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
            N° Comprobante / Recibo <span className="text-neutral-400 font-normal ml-1">(opcional)</span>
          </label>
          <input
            type="text"
            value={comprobante}
            onChange={(e) => setComprobante(e.target.value)}
            placeholder="Ej: REC-00912"
            className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 focus:border-[#E31E24] focus:bg-white rounded-xl text-xs font-semibold text-neutral-900 focus:outline-none transition-all"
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
            className={`flex-1 py-2.5 px-4 rounded-xl text-white text-xs font-black tracking-wide shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
              tipo === 'entrada'
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
            }`}
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <CheckCircle2 size={15} />
                {tipo === 'entrada' ? 'Registrar Ingreso' : 'Registrar Retiro'}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default MovimientoCajaModal;
