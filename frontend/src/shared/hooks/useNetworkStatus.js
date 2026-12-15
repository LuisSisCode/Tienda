import { useState, useEffect, useRef } from 'react';

/**
 * useNetworkStatus Hook
 * 
 * Monitorea en tiempo real el estado de conectividad a internet de la máquina cliente.
 * Detecta desconexiones inmediatas y reconexiones, proporcionando una ventana de confirmación
 * (justReconnected) para notificar al usuario de forma no intrusiva.
 */
export const useNetworkStatus = () => {
  const [isOnline, setIsOnline] = useState(() => 
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        setJustReconnected(true);
        wasOfflineRef.current = false;

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setJustReconnected(false);
        }, 3500); // Muestra el banner de reconexión durante 3.5 segundos
      }
    };

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
      if (timerRef.current) clearTimeout(timerRef.current);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { isOnline, justReconnected };
};

export default useNetworkStatus;
