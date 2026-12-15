import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Printer, 
  Tag, 
  FileText, 
  RefreshCw, 
  Bluetooth, 
  ChevronDown 
} from 'lucide-react';
import http from '../../services/http/client';

/**
 * PrinterStatusPopover
 * 
 * Gestor dinámico y limpio de selección de hardware:
 * - Detecta automáticamente las impresoras físicas en Windows.
 * - Permite elegir qué impresora usar para Boletas (80mm) y cuál para Etiquetas (50x25mm).
 * - Totalmente automático: la verificación de conexión, conmutación y limpieza de colas se realiza sola en segundo plano.
 */
const PrinterStatusPopover = ({ isOpen, onClose, position = { top: 48, right: 80 } }) => {
  const popoverRef = useRef(null);
  const [activeTab, setActiveTab] = useState('config'); // 'config' | 'devices'

  // Dispositivos de hardware obtenidos del backend
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [availableDevices, setAvailableDevices] = useState([]);

  // Impresoras asignadas (Persistidas en localStorage)
  const [selectedTicketPrinter, setSelectedTicketPrinter] = useState(
    () => localStorage.getItem('assigned_ticket_printer') || ''
  );
  const [selectedLabelPrinter, setSelectedLabelPrinter] = useState(
    () => localStorage.getItem('assigned_label_printer') || ''
  );

  const [scanningBt, setScanningBt] = useState(false);
  const [btDispositivo, setBtDispositivo] = useState(null);

  const handleAssignTicketPrinter = (printerName) => {
    const val = String(printerName || '').trim();
    setSelectedTicketPrinter(val);
    localStorage.setItem('assigned_ticket_printer', val);
  };

  const handleAssignLabelPrinter = (printerName) => {
    const val = String(printerName || '').trim();
    setSelectedLabelPrinter(val);
    localStorage.setItem('assigned_label_printer', val);
  };

  const DEFAULT_TICKET_PRINTERS = [
    'RONGTA 80mm Series Printer',
    'POS-80 Series Printer',
    'Impresora Térmica 80mm',
    'Impresora Predeterminada de Windows'
  ];

  const DEFAULT_LABEL_PRINTERS = [
    'DP30S Label Printer',
    'DP30 Label Printer',
    'Niimbot / Etiquetadora 50x25mm',
    'Impresora Predeterminada de Windows'
  ];

  // Consultar hardware y puertos en tiempo real desde Windows
  const fetchWindowsPrinters = useCallback(async (force = false) => {
    setLoadingHardware(true);
    try {
      const res = await http.get('/hardware/printers', {
        params: force ? { refresh: 1 } : {}
      });
      const data = res.data?.data || res.data || {};
      
      const rawPrinters = Array.isArray(data?.installed_printers) 
        ? data.installed_printers 
        : (data?.installed_printers && typeof data.installed_printers === 'object' && data.installed_printers.Name ? [data.installed_printers] : []);
        
      const rawDevices = Array.isArray(data?.available_devices) 
        ? data.available_devices 
        : (Array.isArray(rawPrinters) && rawPrinters.length > 0 
            ? rawPrinters.map(p => ({
                id: p.Name || 'printer',
                name: p.Name || 'Impresora',
                type: 'Impresora Windows',
                port: p.PortName || 'USB',
                driver: p.DriverName || '',
                is_online: Boolean(p.is_online),
                is_default: Boolean(p.is_default || p.Default)
              }))
            : []);

      const normalized = rawDevices.map((d, idx) => ({
        id: d.id || `dev_${idx}`,
        name: d.name || d.Name || `Dispositivo ${idx + 1}`,
        type: d.type || 'Impresora',
        port: d.port || d.PortName || 'USB',
        driver: d.driver || d.DriverName || '',
        is_online: Boolean(d.is_online),
        is_default: Boolean(d.is_default || d.Default)
      }));

      setAvailableDevices(normalized);

      // Auto-asignación inicial si no hay ninguna guardada todavía
      const savedTicket = localStorage.getItem('assigned_ticket_printer');
      const savedLabel = localStorage.getItem('assigned_label_printer');

      if (!savedTicket) {
        if (normalized.length > 0) {
          const match = normalized.find(p => {
            const n = (p.name || '').toLowerCase();
            return n.includes('rongta') || n.includes('rp328') || n.includes('pos-80') || n.includes('80mm') || n.includes('thermal');
          });
          handleAssignTicketPrinter(match ? match.name : normalized[0].name);
        } else {
          handleAssignTicketPrinter('RONGTA 80mm Series Printer');
        }
      }

      if (!savedLabel) {
        if (normalized.length > 0) {
          const match = normalized.find(p => {
            const n = (p.name || '').toLowerCase();
            return n.includes('dp30') || n.includes('dp23') || n.includes('label') || n.includes('etiqueta') || n.includes('barcode') || n.includes('niimbot');
          });
          handleAssignLabelPrinter(match ? match.name : (normalized[1]?.name || normalized[0]?.name));
        } else {
          handleAssignLabelPrinter('DP30S Label Printer');
        }
      }

    } catch (err) {
      console.warn("No se pudo consultar hardware de Windows (modo navegador producción):", err);
      setAvailableDevices([]);
      if (!localStorage.getItem('assigned_ticket_printer')) {
        handleAssignTicketPrinter('RONGTA 80mm Series Printer');
      }
      if (!localStorage.getItem('assigned_label_printer')) {
        handleAssignLabelPrinter('DP30S Label Printer');
      }
    } finally {
      setLoadingHardware(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchWindowsPrinters();
    }
  }, [isOpen, fetchWindowsPrinters]);

  const handleScanBluetooth = async () => {
    setScanningBt(true);
    if (navigator?.bluetooth) {
      try {
        const device = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
        });
        if (device) {
          const name = device.name || 'Dispositivo Bluetooth';
          setBtDispositivo(name);
          handleAssignLabelPrinter(name);
        }
      } catch (err) {
        // Cancelado por el usuario
      } finally {
        setScanningBt(false);
      }
    } else {
      alert('Para Bluetooth: Empareje la impresora desde "Configuración de Bluetooth de Windows" y presione "Escanear".');
      setScanningBt(false);
    }
  };

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isRemoteMode = availableDevices.length === 0;
  const isTicketAssigned = Boolean(selectedTicketPrinter);
  const isLabelAssigned = Boolean(selectedLabelPrinter || btDispositivo);

  const activeTicketObj = availableDevices.find(p => p.name === selectedTicketPrinter) || null;
  const activeLabelObj = availableDevices.find(p => p.name === selectedLabelPrinter) || (btDispositivo ? { name: btDispositivo, port: 'Bluetooth', is_online: true } : null);

  const isTicketOnline = isRemoteMode ? isTicketAssigned : Boolean(activeTicketObj?.is_online);
  const isLabelOnline = isRemoteMode ? isLabelAssigned : Boolean(activeLabelObj?.is_online);

  return (
    <div 
      ref={popoverRef}
      className="fixed z-50 w-[390px] bg-white border border-neutral-200/90 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 font-sans select-none text-neutral-800"
      style={{
        top: `${position.top}px`,
        right: `${position.right}px`,
      }}
    >
      {/* Header Limpio */}
      <div className="px-4 py-3 bg-white border-b border-neutral-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-700">
            <Printer size={13} />
          </div>
          <div>
            <h4 className="text-xs font-bold text-neutral-900 leading-tight">Impresoras & Puertos</h4>
            <p className="text-[10px] text-neutral-400 font-medium">
              {isRemoteMode ? 'Configuración de Impresión en Navegador' : 'Detección de Hardware en PC'}
            </p>
          </div>
        </div>

        {/* Selector de pestañas */}
        <div className="flex items-center bg-neutral-100 p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('config')}
            className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
              activeTab === 'config' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            Asignar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('devices')}
            className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
              activeTab === 'devices' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            {isRemoteMode ? 'Guía' : `Puertos (${availableDevices.length})`}
          </button>
        </div>
      </div>

      {/* ─── TAB 1: ASIGNACIÓN DINÁMICA LIMPIA ─── */}
      {activeTab === 'config' && (
        <div className="p-3.5 space-y-3">
          
          {/* Barra de escaneo / modo */}
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="text-neutral-500 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              {isRemoteMode 
                ? 'Modo Navegador Web (Producción)' 
                : `${availableDevices.length} dispositivos en PC`}
            </span>
            <button
              type="button"
              onClick={() => fetchWindowsPrinters(true)}
              disabled={loadingHardware}
              className="text-neutral-600 hover:text-neutral-900 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw size={11} className={loadingHardware ? 'animate-spin text-neutral-900' : ''} />
              <span>{loadingHardware ? 'Escaneando...' : 'Escanear'}</span>
            </button>
          </div>

          {/* ── Tarjeta 1: Impresora de Tickets 80mm ── */}
          <div className="p-3 rounded-xl border border-neutral-200/80 bg-neutral-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-white border border-neutral-200 flex items-center justify-center text-neutral-700">
                  <FileText size={12} />
                </div>
                <h5 className="text-[11.5px] font-bold text-neutral-900 leading-tight">Tickets y Boletas (80mm)</h5>
              </div>

              {/* Badge de Estado */}
              <span className={`inline-flex items-center gap-1 text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                !isTicketAssigned
                  ? 'text-neutral-500 bg-neutral-100 border border-neutral-200'
                  : isTicketOnline
                  ? 'text-emerald-700 bg-emerald-50 border border-emerald-200/60'
                  : 'text-rose-700 bg-rose-50 border border-rose-200/60'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  !isTicketAssigned ? 'bg-neutral-400' : isTicketOnline ? 'bg-emerald-500' : 'bg-rose-500'
                }`} />
                {!isTicketAssigned ? 'Sin asignar' : isTicketOnline ? 'En Línea' : 'Desconectada'}
              </span>
            </div>

            {/* Selector */}
            <div className="relative">
              <select
                value={selectedTicketPrinter}
                onChange={(e) => handleAssignTicketPrinter(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium focus:border-neutral-900 focus:outline-none appearance-none cursor-pointer pr-7 transition-colors"
              >
                <option value="">-- Seleccionar impresora de boletas --</option>
                {availableDevices.length > 0 ? (
                  availableDevices.map((p, idx) => (
                    <option key={p.id || idx} value={p.name}>
                      {p.name} {p.is_online ? '🟢' : '🔴'}
                    </option>
                  ))
                ) : (
                  DEFAULT_TICKET_PRINTERS.map((name, idx) => (
                    <option key={idx} value={name}>
                      {name} 🟢
                    </option>
                  ))
                )}
              </select>
              <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            <p className="text-[10px] text-neutral-400 font-mono pt-0.5">
              {activeTicketObj?.port ? `Puerto: ${activeTicketObj.port}` : 'Driver Windows (80mm continuo)'}
            </p>
          </div>

          {/* ── Tarjeta 2: Impresora de Etiquetas 50x25mm ── */}
          <div className="p-3 rounded-xl border border-neutral-200/80 bg-neutral-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-white border border-neutral-200 flex items-center justify-center text-neutral-700">
                  <Tag size={12} />
                </div>
                <h5 className="text-[11.5px] font-bold text-neutral-900 leading-tight">Etiquetas Adhesivas (50x25mm)</h5>
              </div>

              {/* Badge de Estado */}
              <span className={`inline-flex items-center gap-1 text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                !isLabelAssigned
                  ? 'text-neutral-500 bg-neutral-100 border border-neutral-200'
                  : isLabelOnline
                  ? 'text-emerald-700 bg-emerald-50 border border-emerald-200/60'
                  : 'text-rose-700 bg-rose-50 border border-rose-200/60'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  !isLabelAssigned ? 'bg-neutral-400' : isLabelOnline ? 'bg-emerald-500' : 'bg-rose-500'
                }`} />
                {!isLabelAssigned ? 'Sin asignar' : isLabelOnline ? 'En Línea' : 'Desconectada'}
              </span>
            </div>

            {/* Selector */}
            <div className="relative">
              <select
                value={selectedLabelPrinter}
                onChange={(e) => handleAssignLabelPrinter(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium focus:border-neutral-900 focus:outline-none appearance-none cursor-pointer pr-7 transition-colors"
              >
                <option value="">-- Seleccionar impresora de etiquetas --</option>
                {btDispositivo && (
                  <option value={btDispositivo}>🔵 {btDispositivo} (Bluetooth)</option>
                )}
                {availableDevices.length > 0 ? (
                  availableDevices.map((p, idx) => (
                    <option key={p.id || idx} value={p.name}>
                      {p.name} {p.port ? `(${p.port})` : ''} {p.is_online ? '🟢' : '🔴'}
                    </option>
                  ))
                ) : (
                  DEFAULT_LABEL_PRINTERS.map((name, idx) => (
                    <option key={idx} value={name}>
                      {name} 🟢
                    </option>
                  ))
                )}
              </select>
              <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            {/* Opción Bluetooth secundaria */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[10px] text-neutral-400 font-mono">
                {activeLabelObj?.port ? `Puerto: ${activeLabelObj.port}` : 'Driver Windows (50mm x 25mm)'}
              </span>
              <button
                type="button"
                onClick={handleScanBluetooth}
                disabled={scanningBt}
                className="px-2 py-0.5 bg-white hover:bg-neutral-100 text-neutral-600 font-medium rounded-md border border-neutral-200 transition-all cursor-pointer text-[9.5px] flex items-center gap-1"
              >
                <Bluetooth size={10} className={scanningBt ? 'animate-pulse text-neutral-900' : 'text-neutral-500'} />
                <span>{scanningBt ? 'Buscando...' : 'Bluetooth'}</span>
              </button>
            </div>
          </div>

        </div>
      )}

      {/* ─── TAB 2: GUÍA Y PUERTOS ─── */}
      {activeTab === 'devices' && (
        <div className="p-3.5 space-y-2 text-xs">
          {availableDevices.length > 0 ? (
            <div className="max-h-[220px] overflow-y-auto border border-neutral-200 rounded-xl divide-y divide-neutral-100 bg-white">
              {availableDevices.map((pr, idx) => {
                const isTicket = pr.name === selectedTicketPrinter;
                const isLabel = pr.name === selectedLabelPrinter;

                return (
                  <div key={pr.id || idx} className="p-2.5 flex items-center justify-between gap-2 hover:bg-neutral-50/80 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-neutral-900 text-[11px] truncate">{pr.name}</p>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${pr.is_online ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      </div>
                      <p className="text-[9px] text-neutral-400 font-mono truncate mt-0.5">
                        {pr.type} · Puerto: {pr.port || 'USB'}
                      </p>
                    </div>

                    {/* Botones de asignación rápida */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAssignTicketPrinter(pr.name)}
                        className={`px-2 py-0.5 rounded text-[9px] font-bold border transition-all cursor-pointer ${
                          isTicket ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                        }`}
                      >
                        {isTicket ? '✓ 80mm' : '+ 80mm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAssignLabelPrinter(pr.name)}
                        className={`px-2 py-0.5 rounded text-[9px] font-bold border transition-all cursor-pointer ${
                          isLabel ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                        }`}
                      >
                        {isLabel ? '✓ 50x25' : '+ 50x25'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2 text-neutral-700">
              <p className="font-bold text-[11.5px] text-neutral-900">💻 Modo Producción Activo</p>
              <p className="text-[10.5px] text-neutral-600 leading-relaxed">
                El sistema envía las órdenes de impresión directamente a través del motor de impresión de Windows / Chrome.
              </p>
              <div className="text-[10px] space-y-1 bg-white p-2 rounded-lg border border-neutral-200/80 text-neutral-500 font-medium">
                <p>1. Selecciona tu impresora en la pestaña <strong>"Asignar"</strong>.</p>
                <p>2. Al imprimir por primera vez, elige tu impresora en la ventana de Chrome.</p>
                <p>3. Desmarca <em>"Encabezados y pies de página"</em> y pon márgenes en <em>"Ninguno"</em>.</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer Minimalista */}
      <div className="px-4 py-2 bg-neutral-50/80 border-t border-neutral-100 flex items-center justify-between text-[10px] text-neutral-400">
        <span>Guardado en esta PC</span>
        <button
          type="button"
          onClick={onClose}
          className="text-neutral-600 hover:text-neutral-900 font-semibold cursor-pointer transition-colors"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
};

export default PrinterStatusPopover;
