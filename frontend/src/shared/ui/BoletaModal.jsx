import React, { useRef, useEffect, useState } from 'react';
import { Printer, X, FileText } from 'lucide-react';
import TicketTemplate from '../components/ui/TicketTemplate';
import alquileresService from '../../services/modules/alquileres.service';
import ventasService from '../../services/modules/ventas.service';

import { printThermalTicket } from '../utils/printThermal';

/**
 * BoletaModal
 *
 * Muestra el ticket térmico nativo vectorial (80mm con corte automático)
 * y gestiona la impresión directa del cliente.
 *
 * @param {boolean}  isOpen   - Si el modal está abierto
 * @param {Function} onClose  - Callback al cerrar
 * @param {string}   url      - URL del endpoint de la boleta para resolver tipo e ID
 * @param {string}   [title]  - Título opcional del modal
 */
const BoletaModal = ({
  isOpen,
  onClose,
  url,
  id: propId,
  ventaId,
  alquilerId,
  tipo: propTipo,
  title = "Ticket Resumen de Venta"
}) => {
  const [transaccion, setTransaccion] = useState(null);
  const [loading, setLoading] = useState(false);
  const [imprimiendo, setImprimiendo] = useState(false);

  // Detectar tipo e ID a partir de props directas o del formato de la URL
  const match = url ? url.match(/\/(alquileres|ventas)\/(\d+)/) : null;
  const tipo = propTipo || (ventaId ? 'venta' : alquilerId ? 'alquiler' : (match ? (match[1] === 'alquileres' ? 'alquiler' : 'venta') : 'venta'));
  const id = propId || ventaId || alquilerId || (match ? match[2] : null);

  // Cerrar al presionar la tecla ESC
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Cargar datos por API
  useEffect(() => {
    if (!id || !tipo || !isOpen) {
      setTransaccion(null);
      return;
    }

    setLoading(true);
    const serviceCall = tipo === 'alquiler'
      ? alquileresService.obtener(id)
      : ventasService.ventas.obtener(id);

    serviceCall
      .then((res) => {
        const data = res.data?.data || res.data;
        setTransaccion(data);
      })
      .catch((err) => {
        console.error("Error al cargar la boleta en el frontend:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id, tipo, isOpen]);

  if (!isOpen) return null;

  const handlePrint = () => {
    setImprimiendo(true);
    printThermalTicket('react-pos-ticket-print', () => {
      setImprimiendo(false);
    });
  };

  const handleBackdropMouseDown = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onMouseDown={handleBackdropMouseDown}
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-neutral-100 max-w-md w-full overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-neutral-900 px-5 sm:px-6 py-3.5 text-white flex items-center justify-between shrink-0 border-b border-neutral-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText size={18} className="text-[#E31E24] shrink-0" />
            <h2 className="text-sm font-black tracking-tight text-white truncate">{title}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePrint}
              disabled={loading || !transaccion}
              className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
            >
              <Printer size={14} /> Imprimir
            </button>
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Cuerpo del Modal (Previsualización del Ticket térmico con scroll optimizado) */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1 bg-neutral-100/70 flex flex-col items-center justify-start min-h-[300px] scroll-smooth">
          {loading ? (
            <div className="my-auto text-center text-neutral-500 font-bold space-y-2 py-12">
              <div className="w-8 h-8 border-4 border-[#E31E24] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs">Generando vista del ticket...</p>
            </div>
          ) : transaccion ? (
            <div 
              id="react-pos-ticket-print" 
              className="w-full max-w-[360px] bg-white border border-neutral-200/90 shadow-md rounded-2xl overflow-hidden p-2 sm:p-3 flex justify-center shrink-0 mb-2"
            >
              <TicketTemplate tipo={tipo} transaccion={transaccion} />
            </div>
          ) : (
            <div className="my-auto text-center py-12">
              <p className="text-xs text-neutral-400 font-bold">No se pudieron recuperar los datos de la boleta.</p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default BoletaModal;

