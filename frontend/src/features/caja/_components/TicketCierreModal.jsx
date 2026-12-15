import React, { useRef, useState } from 'react';
import { Printer, X, FileText } from 'lucide-react';
import { printThermalTicket } from '../../../shared/utils/printThermal';

const TicketCierreModal = ({ isOpen, onClose, ticketData }) => {
  const ticketRef = useRef(null);
  const [imprimiendo, setImprimiendo] = useState(false);

  const caja = ticketData?.caja;
  const resumen = ticketData?.resumen;

  const cleanObservaciones = React.useMemo(() => {
    const obs = caja?.observaciones?.trim();
    if (!obs) return null;
    if (obs.startsWith('CIERRE DE CAJA AUDITADO.')) {
      const match = obs.match(/Comentario de cierre:\s*(.+)$/m);
      if (match && match[1] && match[1].trim().toLowerCase() !== 'ninguno') {
        return match[1].trim();
      }
      return null;
    }
    return obs;
  }, [caja?.observaciones]);

  if (!isOpen || !ticketData) return null;

  const handlePrint = async () => {
    const content = ticketRef.current;
    if (!content) return;

    setImprimiendo(true);
    try {
      await printThermalTicket(content, {
        onComplete: () => setImprimiendo(false),
        onError: () => setImprimiendo(false)
      });
    } catch (err) {
      console.warn("Error al imprimir reporte de caja:", err);
      setImprimiendo(false);
    }
  };

  const fmt = (v) => Number(v ?? 0).toFixed(2);
  const fmtFecha = (f) => f ? new Date(f).toLocaleString('es-BO') : 'N/A';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="ticket-cierre-title">
      <div className="bg-white rounded-2xl shadow-2xl border border-neutral-100 max-w-md w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-white px-6 py-4.5 border-b border-neutral-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-50 border border-red-100 rounded-xl text-[#E31E24]">
              <FileText size={18} strokeWidth={2.2} />
            </div>
            <h2 id="ticket-cierre-title" className="text-sm font-extrabold tracking-tight text-neutral-900">Ticket Resumen de Caja</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Imprimir ticket térmico o Guardar como PDF"
            >
              <Printer size={13} /> Imprimir / PDF
            </button>
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="Cerrar modal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Ticket Content Scrollable */}
        <div className="p-6 overflow-y-auto flex-1 bg-neutral-50">
          <div
            ref={ticketRef}
            className="gianna-ticket-root bg-white p-6 rounded-xl border border-neutral-200 shadow-sm font-mono text-xs text-neutral-800 space-y-3"
          >
            {/* Header Ticket */}
            <div className="text-center border-b border-dashed border-neutral-300 pb-3">
              <h1 className="font-serif font-black text-2xl tracking-widest uppercase text-neutral-900 leading-tight">GIANNA</h1>
              <p className="font-sans text-[10px] tracking-[4px] text-neutral-800 font-extrabold uppercase mt-0.5">MODA</p>
              <p className="text-[10px] text-neutral-500 font-bold mt-1">ARQUEO DE CAJA</p>
              <p className="text-[10px] text-neutral-600 font-bold mt-0.5">Caja #{caja?.id_caja} ({caja?.estado?.toUpperCase()})</p>
            </div>

            {/* Datos Turno */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-300 pb-3">
              <div className="flex justify-between">
                <span className="text-neutral-500">Apertura:</span>
                <span className="font-bold">{fmtFecha(caja?.fecha_apertura)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Cierre:</span>
                <span className="font-bold">{fmtFecha(caja?.fecha_cierre)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Responsable:</span>
                <span className="font-bold">{caja?.usuario_apertura?.nombre || 'Sistema'}</span>
              </div>
            </div>

            {/* Desglose Ventas y Alquileres */}
            <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-3">
              <span className="font-black text-neutral-900 block text-[11px] uppercase">Desglose de Operaciones</span>
              <div className="flex justify-between">
                <span>Ventas Efectivo ({resumen?.cantidad_ventas ?? 0}):</span>
                <span className="font-bold text-emerald-700">Bs {fmt(resumen?.ventas_efectivo)}</span>
              </div>
              <div className="flex justify-between">
                <span>Ventas Transferencia / QR:</span>
                <span className="font-bold">Bs {fmt(resumen?.ventas_transferencia)}</span>
              </div>
              {Number(resumen?.ventas_tarjeta ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>Ventas Tarjeta:</span>
                  <span className="font-bold">Bs {fmt(resumen?.ventas_tarjeta)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Alquileres Efectivo ({resumen?.cantidad_alquileres ?? 0}):</span>
                <span className="font-bold text-purple-700">Bs {fmt(resumen?.alquileres_efectivo)}</span>
              </div>
              {Number(resumen?.alquileres_transferencia ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>Alquileres Transferencia:</span>
                  <span className="font-bold">Bs {fmt(resumen?.alquileres_transferencia)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-200 pt-1 font-bold">
                <span>Total Facturado Turno:</span>
                <span className="text-neutral-900">Bs {fmt(Number(resumen?.ventas_total ?? 0) + Number(resumen?.alquileres_total ?? 0))}</span>
              </div>
            </div>

            {/* Balance Efectivo Físico */}
            <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-3">
              <span className="font-black text-neutral-900 block text-[11px] uppercase">Balance Efectivo en Gaveta</span>
              <div className="flex justify-between">
                <span>(+) Monto Apertura:</span>
                <span>Bs {fmt(resumen?.monto_apertura)}</span>
              </div>
              <div className="flex justify-between">
                <span>(+) Ventas Efectivo:</span>
                <span className="font-semibold text-emerald-700">Bs {fmt(resumen?.ventas_efectivo)}</span>
              </div>
              <div className="flex justify-between">
                <span>(+) Alquileres Efectivo:</span>
                <span className="font-semibold text-purple-700">Bs {fmt(resumen?.alquileres_efectivo)}</span>
              </div>
              {Number(resumen?.garantias_recibidas ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>(+) Garantías Recibidas:</span>
                  <span className="font-semibold text-teal-700">Bs {fmt(resumen?.garantias_recibidas)}</span>
                </div>
              )}
              {Number(resumen?.entradas_manuales ?? (Number(resumen?.garantias_recibidas ?? 0) > 0 ? 0 : resumen?.entradas_efectivo)) > 0 && (
                <div className="flex justify-between">
                  <span>(+) Entradas Manuales:</span>
                  <span>Bs {fmt(resumen?.entradas_manuales ?? resumen?.entradas_efectivo)}</span>
                </div>
              )}
              {Number(resumen?.salidas_manuales ?? resumen?.salidas_efectivo) > 0 && (
                <div className="flex justify-between">
                  <span>(-) Salidas Manuales:</span>
                  <span className="text-rose-700">Bs {fmt(resumen?.salidas_manuales ?? resumen?.salidas_efectivo)}</span>
                </div>
              )}
              {Number(resumen?.garantias_devueltas ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>(-) Garantías Devueltas:</span>
                  <span className="text-rose-700">Bs {fmt(resumen?.garantias_devueltas)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-amber-700 border-t border-neutral-200 pt-1 text-xs">
                <span>(=) Efectivo Esperado:</span>
                <span>Bs {fmt(resumen?.monto_esperado_efectivo)}</span>
              </div>
            </div>

            {/* Resultado Arqueo (si está cerrada) */}
            {caja?.monto_cierre !== null && caja?.monto_cierre !== undefined && (
              <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-3">
                <span className="font-black text-neutral-900 block text-[11px] uppercase">Resultado del Arqueo</span>
                <div className="flex justify-between">
                  <span>Físico Reportado:</span>
                  <span className="font-bold">Bs {fmt(caja?.monto_cierre)}</span>
                </div>
                <div className="flex justify-between font-black text-xs">
                  <span>Diferencia:</span>
                  <span className={
                    Number(caja.monto_cierre) - Number(resumen?.monto_esperado_efectivo) === 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  }>
                    Bs {fmt(Number(caja.monto_cierre) - Number(resumen?.monto_esperado_efectivo))}
                  </span>
                </div>
              </div>
            )}

            {/* Observaciones */}
            {cleanObservaciones && (
              <div className="text-[10px] text-neutral-600 pt-1">
                <span className="font-bold block">Notas / Observaciones:</span>
                <p className="italic whitespace-pre-wrap">{cleanObservaciones}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TicketCierreModal;
