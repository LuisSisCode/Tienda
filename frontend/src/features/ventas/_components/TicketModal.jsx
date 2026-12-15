import React from 'react';
import {
  CheckCircle2, Printer, Plus, X, Receipt,
  Calendar, CreditCard, Hash, Package,
} from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import Button from '../../../shared/ui/Button';
import Badge from '../../../shared/ui/Badge';
import http from '../../../services/http/client';
import ventasService from '../../../services/modules/ventas.service';
import TicketTemplate from '../../../shared/components/ui/TicketTemplate';
import { printThermalTicket } from '../../../shared/utils/printThermal';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;

const formatFecha = (isoStr) => {
  if (!isoStr) return '—';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'pm' : 'am';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const formattedHours = String(hours).padStart(2, '0');
    return `${day}/${month}/${year} ${formattedHours}:${minutes} ${ampm}`;
  } catch {
    return isoStr;
  }
};

/**
 * TicketModal
 *
 * Muestra el resumen de la venta confirmada exitosamente.
 * Permite imprimir la boleta térmica nativa (80mm con corte automático).
 * y lanzar una nueva venta.
 */
const TicketModal = ({ venta, onClose, onNuevaVenta }) => {
  if (!venta) return null;

  const [imprimiendo, setImprimiendo] = React.useState(false);

  const handleImprimirBoleta = () => {
    setImprimiendo(true);
    printThermalTicket('react-pos-ticket-print-pos', () => {
      setImprimiendo(false);
    });
  };

  const detalles = venta.detalles ?? [];
  const totalItems = detalles.reduce((a, d) => a + (d.cantidad ?? 1), 0);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      closeOnBackdrop={false}
      title={
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center">
            <CheckCircle2 size={15} className="text-emerald-600" />
          </div>
          <span>Venta Registrada</span>
        </div>
      }
      subtitle="La venta fue procesada exitosamente"
      footer={
        <div className="flex items-center gap-4 w-full">
          <Button
            variant="outline"
            size="lg"
            className="gap-2 rounded-xl min-h-[48px] flex-1 py-3 active:scale-95 transition-all text-xs font-black uppercase"
            onClick={handleImprimirBoleta}
            disabled={imprimiendo}
          >
            {imprimiendo ? (
              <span className="w-4 h-4 border-2 border-neutral-300 border-t-[#E31E24] rounded-full animate-spin inline-block mr-1" />
            ) : (
              <Printer size={15} />
            )}
            {imprimiendo ? 'Cargando...' : 'Imprimir Boleta'}
          </Button>
          <Button
            variant="primary"
            size="lg"
            className="gap-2 rounded-xl min-h-[48px] flex-1 py-3 active:scale-95 transition-all text-xs font-black uppercase bg-[#E31E24]"
            onClick={onNuevaVenta}
          >
            <Plus size={15} />
            Nueva Venta
          </Button>
        </div>
      }
    >
      <div className="touch-pan-y outline-none" style={{ touchAction: 'pan-y' }}>
      {/* Boleta header */}
      <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 border border-emerald-200 rounded-2xl p-4 mb-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <Receipt size={13} className="text-emerald-600" />
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">
                Boleta de Venta
              </span>
            </div>
            <p className="text-2xl font-black text-neutral-800 font-mono">
              #{String(venta.numero_boleta ?? venta.id).padStart(6, '0')}
            </p>
          </div>
          <Badge variant="success" className="text-[9px] px-2 py-0.5 font-black uppercase">
            Completada
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
            <Calendar size={11} />
            <span>{formatFecha(venta.fecha_hora)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
            <CreditCard size={11} />
            <span>{venta.metodo_pago?.nombre ?? '—'}</span>
          </div>
          {venta.usuario?.nombre && (
            <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 col-span-2">
              <Hash size={11} />
              <span>Vendedor: {venta.usuario.nombre}</span>
            </div>
          )}
        </div>
      </div>

      {/* Items table */}
      <div className="mb-4">
        <div className="flex items-center gap-1.5 mb-2">
          <Package size={12} className="text-neutral-400" />
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
            Detalle de Productos ({totalItems} prenda{totalItems !== 1 ? 's' : ''})
          </span>
        </div>

        <div className="border border-neutral-100 rounded-xl overflow-hidden max-h-56 overflow-y-auto overscroll-contain">
          {detalles.length === 0 ? (
            <p className="text-xs text-neutral-400 text-center py-4">Sin detalles disponibles</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10 bg-neutral-50 border-b border-neutral-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <tr className="text-neutral-400 font-bold uppercase text-[9px] tracking-wider">
                  <th className="py-2 px-3 text-left bg-neutral-50">Producto</th>
                  <th className="py-2 px-3 text-center bg-neutral-50">Cant.</th>
                  <th className="py-2 px-3 text-right bg-neutral-50">P. Unit.</th>
                  <th className="py-2 px-3 text-right bg-neutral-50">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {detalles.map((d) => {
                  const nombre =
                    d.variante?.producto?.nombre ??
                    d.pieza?.producto?.nombre ??
                    d.nombre ??
                    '—';
                  const getTalla = (obj) => typeof obj?.talla === 'object' ? (obj.talla?.valor || obj.talla?.nombre) : obj?.talla;
                  const getColor = (obj) => typeof obj?.color === 'object' ? (obj.color?.nombre || obj.color?.valor) : obj?.color;
                  const variante = d.variante
                    ? [getTalla(d.variante), getColor(d.variante)].filter(Boolean).join(' / ')
                    : d.pieza
                    ? [getTalla(d.pieza), getColor(d.pieza)].filter(Boolean).join(' / ')
                    : null;

                  return (
                    <tr
                      key={d.id}
                      className="border-b border-neutral-50 last:border-0 hover:bg-neutral-50/50 transition-all"
                    >
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-neutral-700 leading-tight">{nombre}</p>
                        {variante && (
                          <p className="text-[9px] text-neutral-400 mt-0.5">{variante}</p>
                        )}
                        {d.pieza && (
                          <Badge variant="neutral" className="text-[7px] px-1 py-0 mt-0.5">
                            P. única
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-neutral-700">
                        {d.cantidad}
                      </td>
                      <td className="py-2.5 px-3 text-right text-neutral-500">
                        {fmt(d.precio_unitario)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-neutral-800">
                        {fmt(d.subtotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Totals summary */}
      <div className="bg-neutral-50 border border-neutral-100 rounded-xl p-3 space-y-1.5">
        <div className="flex justify-between text-xs text-neutral-500">
          <span>Subtotal</span>
          <span className="font-semibold">{fmt(venta.subtotal)}</span>
        </div>
        {Number(venta.descuento ?? 0) > 0 && (
          <div className="flex justify-between text-xs text-emerald-600">
            <span>Descuento</span>
            <span className="font-semibold">- {fmt(venta.descuento)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm font-black text-neutral-800 pt-1 border-t border-neutral-200">
          <span>TOTAL</span>
          <span className="text-[#E31E24] text-base">{fmt(venta.total)}</span>
        </div>
        {venta.monto_recibido != null && (
          <>
            <div className="flex justify-between text-xs text-neutral-500">
              <span>Monto Recibido</span>
              <span className="font-semibold">{fmt(venta.monto_recibido)}</span>
            </div>
            <div className="flex justify-between text-xs text-emerald-600">
              <span>Cambio</span>
              <span className="font-bold">{fmt(venta.cambio ?? 0)}</span>
            </div>
          </>
        )}
      </div>

      <div className="hidden print:block">
        <div id="react-pos-ticket-print-pos">
          <TicketTemplate tipo="venta" transaccion={venta} />
        </div>
      </div>
    </div>
    </Modal>
  );
};

export default TicketModal;
