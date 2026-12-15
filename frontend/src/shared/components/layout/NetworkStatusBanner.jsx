import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import useNetworkStatus from '../../hooks/useNetworkStatus';

/**
 * NetworkStatusBanner
 * 
 * Barra informativa no intrusiva que alerta al usuario cuando pierde la conexión a internet
 * o cuando se restablece la red, previniendo errores de sincronización y falsas alarmas de hardware.
 */
const NetworkStatusBanner = () => {
  const { isOnline, justReconnected } = useNetworkStatus();

  if (isOnline && !justReconnected) {
    return null;
  }

  if (!isOnline) {
    return (
      <div 
        role="alert"
        aria-live="assertive"
        className="w-full bg-amber-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-between shadow-sm border-b border-amber-700/50 transition-all duration-300 z-50 select-none animate-fadeIn"
      >
        <div className="flex items-center gap-2.5 mx-auto sm:mx-0">
          <WifiOff size={15} className="shrink-0 animate-pulse text-amber-200" />
          <span>
            <strong className="font-bold">Sin conexión a internet:</strong> El sistema pausó las consultas automáticas para evitar acumulación de peticiones y pérdida de datos.
          </span>
        </div>
        <span className="hidden md:inline text-[11px] text-amber-100/90 font-mono">
          Modo offline preventivo
        </span>
      </div>
    );
  }

  if (justReconnected) {
    return (
      <div 
        role="status"
        aria-live="polite"
        className="w-full bg-emerald-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-between shadow-sm border-b border-emerald-700/50 transition-all duration-300 z-50 select-none animate-fadeIn"
      >
        <div className="flex items-center gap-2.5 mx-auto sm:mx-0">
          <Wifi size={15} className="shrink-0 text-emerald-200" />
          <span>
            <strong className="font-bold">Conexión restablecida:</strong> Se recuperó la conexión con el servidor. Sincronizando estado en vivo...
          </span>
        </div>
        <span className="hidden md:inline text-[11px] text-emerald-100/90 font-mono">
          En línea
        </span>
      </div>
    );
  }

  return null;
};

export default NetworkStatusBanner;
