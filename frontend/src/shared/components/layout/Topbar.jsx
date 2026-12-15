import React, { useState, useEffect, useRef } from 'react';
import { useNotifications } from '../../../context/NotificationsContext';
import http from '../../../services/http/client';
import NotificationsPopover from '../../ui/NotificationsPopover';
import PrinterStatusPopover from '../../ui/PrinterStatusPopover';
import { Menu, BellRing, Bell, Calendar, Printer } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const Topbar = ({ onMenuClick }) => {
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const [currentDate, setCurrentDate] = useState('');
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isPrinterOpen, setIsPrinterOpen] = useState(false);
  const [printersConnected, setPrintersConnected] = useState(0);
  const [popoverPos, setPopoverPos] = useState({ top: 48, right: 16 });
  const [printerPos, setPrinterPos] = useState({ top: 48, right: 80 });
  const buttonRef = useRef(null);
  const printerButtonRef = useRef(null);

  useEffect(() => {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const date = new Date().toLocaleDateString('es-ES', options);
    setCurrentDate(date.charAt(0).toUpperCase() + date.slice(1));
  }, []);

  const [printerStatusInfo, setPrinterStatusInfo] = useState({
    ticketOnline: false,
    labelOnline: false,
    hasTicket: false,
    hasLabel: false,
    text: 'Impresoras no configuradas',
  });

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const timeoutIdRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    const clearScheduledCheck = () => {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
    };

    const scheduleNextCheck = (delayMs) => {
      clearScheduledCheck();
      if (!isMounted) return;
      timeoutIdRef.current = setTimeout(() => {
        checkRealStatus();
      }, delayMs);
    };

    const checkRealStatus = async () => {
      // 1. Si no hay conexión a internet activa, no lanzar peticiones que generen errores de red
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (isMounted) {
          const ticketName = localStorage.getItem('assigned_ticket_printer') || '';
          const labelName = localStorage.getItem('assigned_label_printer') || '';
          if (ticketName || labelName) {
            setPrinterStatusInfo(prev => ({
              ...prev,
              text: 'Sin conexión (verificación en pausa)',
            }));
          }
        }
        scheduleNextCheck(30000);
        return;
      }

      // 2. Si la pestaña está oculta/minimizada, suspender el sondeo para ahorrar recursos
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }

      // 3. Semáforo anti-acumulación: si ya hay una petición en curso, omitir
      if (inFlightRef.current) {
        return;
      }

      const ticketName = localStorage.getItem('assigned_ticket_printer') || '';
      const labelName = localStorage.getItem('assigned_label_printer') || '';

      if (!ticketName && !labelName) {
        if (isMounted) {
          setPrinterStatusInfo({
            ticketOnline: false,
            labelOnline: false,
            hasTicket: false,
            hasLabel: false,
            text: 'Sin impresoras asignadas',
          });
          setPrintersConnected(0);
        }
        return;
      }

      inFlightRef.current = true;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      let nextDelay = isPrinterOpen ? 15000 : 45000; // 15s si popover abierto, 45s en reposo

      try {
        const res = await http.get('/hardware/printers', {
          signal: abortControllerRef.current.signal,
        });
        const rawPrinters = res.data?.installed_printers || res.data?.data?.installed_printers || [];
        const printers = Array.isArray(rawPrinters) ? rawPrinters : (rawPrinters && typeof rawPrinters === 'object' && rawPrinters.Name ? [rawPrinters] : []);

        const ticketPr = printers.find(p => (p.Name || p.name) === ticketName);
        const labelPr = printers.find(p => (p.Name || p.name) === labelName);

        const ticketOnline = ticketPr ? (!ticketPr.WorkOffline && (ticketPr.PrinterStatus === 3 || ticketPr.PrinterStatus === 0 || ticketPr.is_online)) : false;
        const labelOnline = labelPr ? (!labelPr.WorkOffline && (labelPr.PrinterStatus === 3 || labelPr.PrinterStatus === 0 || labelPr.is_online)) : false;

        let onlineCount = (ticketOnline ? 1 : 0) + (labelOnline ? 1 : 0);

        let desc = [];
        if (ticketName) desc.push(`Ticket (${ticketName}): ${ticketOnline ? '🟢 En Línea' : '🔴 Desconectada'}`);
        if (labelName) desc.push(`Etiquetas (${labelName}): ${labelOnline ? '🟢 En Línea' : '🔴 Desconectada'}`);

        if (isMounted) {
          setPrinterStatusInfo({
            ticketOnline,
            labelOnline,
            hasTicket: Boolean(ticketName),
            hasLabel: Boolean(labelName),
            text: desc.join(' | ') || 'Impresoras',
          });
          setPrintersConnected(onlineCount);
        }
      } catch (err) {
        // Ignorar cancelaciones intencionales por AbortController
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || err?.message === 'canceled') {
          return;
        }

        if (isMounted) {
          const hasTicket = Boolean(ticketName);
          const hasLabel = Boolean(labelName);
          setPrintersConnected(0);

          const isOfflineOrNetErr = !navigator.onLine || err?.code === 'ERR_NETWORK' || err?.message?.includes('Network');
          setPrinterStatusInfo({
            ticketOnline: false,
            labelOnline: false,
            hasTicket,
            hasLabel,
            text: isOfflineOrNetErr ? 'Sin conexión para verificar impresoras' : 'Error al consultar estado de impresoras',
          });
        }
        nextDelay = 60000; // Si falla, esperar 60s antes de reintentar
      } finally {
        inFlightRef.current = false;
        if (isMounted) {
          scheduleNextCheck(nextDelay);
        }
      }
    };

    checkRealStatus();

    const handleStorageChange = () => checkRealStatus();
    const handleOnline = () => checkRealStatus();
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkRealStatus();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      clearScheduledCheck();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isPrinterOpen]);

  const handleTogglePrinter = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (printerButtonRef.current) {
      const rect = printerButtonRef.current.getBoundingClientRect();
      setPrinterPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(8, Math.round(window.innerWidth - rect.right))
      });
    }
    setIsPrinterOpen((prev) => !prev);
  };

  const handleToggleNotif = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPopoverPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(8, Math.round(window.innerWidth - rect.right))
      });
    }
    setIsNotifOpen((prev) => !prev);
  };

  const getPageTitle = () => {
    if (location.pathname.startsWith('/admin/inventario')) {
      if (location.pathname.endsWith('/fardos')) return 'Control de Fardos';
      if (location.pathname.endsWith('/proveedores')) return 'Directorio de Proveedores';
      return 'Inventario';
    }
    const titles = {
      '/admin/dashboard': 'Panel de Control',
      '/admin/ventas': 'Módulo de Ventas',
      '/admin/alquileres': 'Módulo de Alquileres',
      '/admin/finanzas': 'Flujo de Caja y Gastos',
      '/admin/reportes': 'Reportes y Analíticas',
      '/admin/configuracion': 'Ajustes del Sistema',
    };
    return titles[location.pathname] || 'Administración';
  };

  return (
    <header className="h-11 bg-white border-b border-neutral-200/80 flex items-center justify-between px-4 lg:px-6 shrink-0 font-sans select-none relative z-50">
      {/* Left items */}
      <div className="flex items-center space-x-3">
        {/* Toggle mobile sidebar */}
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden w-8 h-8 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:text-neutral-800 hover:bg-neutral-50 transition-all cursor-pointer"
        >
          <Menu size={16} />
        </button>

        <div className="flex items-center space-x-3">
          <h2 className="text-sm font-bold text-neutral-800 tracking-tight">{getPageTitle()}</h2>
          <span className="hidden sm:inline text-neutral-300">|</span>
          <div className="hidden sm:flex items-center text-[10px] text-neutral-400 font-medium space-x-1">
            <Calendar size={11} />
            <span>{currentDate}</span>
          </div>
        </div>
      </div>

      {/* Right items */}
      <div className="flex items-center space-x-3">
        {/* Hardware & Printers Status Button */}
        <div className="relative z-50">
          <button
            ref={printerButtonRef}
            type="button"
            onClick={handleTogglePrinter}
            title={`Hardware de Impresión: ${printerStatusInfo.text}`}
            className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
              isPrinterOpen
                ? 'bg-neutral-900 text-white border-neutral-900'
                : 'border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 bg-white'
            }`}
          >
            <Printer size={13} className={isPrinterOpen ? 'text-white' : 'text-neutral-500'} />
            <span className="hidden md:inline text-[11px] font-bold">
              Impresoras
            </span>
            <span 
              className={`w-2 h-2 rounded-full transition-colors ${
                printersConnected >= 2 
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]' 
                  : printersConnected === 1 
                  ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]' 
                  : (printerStatusInfo.hasTicket || printerStatusInfo.hasLabel)
                  ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.6)]'
                  : 'bg-neutral-400'
              }`} 
              title={printerStatusInfo.text} 
            />
          </button>

          <PrinterStatusPopover
            isOpen={isPrinterOpen}
            onClose={() => setIsPrinterOpen(false)}
            position={printerPos}
          />
        </div>

        {/* Contenedor de Notificaciones */}
        <div className="relative z-50">
          <button
            ref={buttonRef}
            type="button"
            onClick={handleToggleNotif}
            title="Centro de Alertas y Notificaciones"
            className={`relative w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
              isNotifOpen
                ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                : 'border-neutral-200 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80'
            }`}
          >
            {unreadCount > 0 ? (
              <BellRing size={15} className="text-rose-500 animate-wiggle pointer-events-none" />
            ) : (
              <Bell size={15} className="pointer-events-none" />
            )}
            
            {/* Pastilla con Contador Numérico de Notificaciones */}
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-black font-mono leading-none ring-2 ring-white shadow-md pointer-events-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Diálogo Desplegable de Notificaciones Anchored */}
          <NotificationsPopover
            isOpen={isNotifOpen}
            onClose={() => setIsNotifOpen(false)}
            position={popoverPos}
          />
        </div>
      </div>
    </header>
  );
};

export default Topbar;

