import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle, AlertCircle, XCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((messageOrObj, type = 'success') => {
    let message = messageOrObj;
    let toastType = type;
    if (typeof messageOrObj === 'object' && messageOrObj !== null) {
      message = messageOrObj.message || messageOrObj.title || JSON.stringify(messageOrObj);
      toastType = messageOrObj.type || type || 'success';
    }
    const id = Date.now() + Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: toastType }]);

    // Auto remove after 4 seconds
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const addToast = showToast;

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, addToast }}>
      {children}
      
      {/* Global Toast Portal/Container */}
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[10000] flex flex-col space-y-3 pointer-events-none items-center">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center space-x-3 py-3.5 px-5 rounded-2xl shadow-xl border text-[11px] font-semibold font-sans tracking-wide pointer-events-auto animate-fade-in w-max max-w-md transition-all duration-300 ${
              t.type === 'success' ? 'bg-emerald-50/95 border-emerald-100 text-emerald-800' :
              t.type === 'error' ? 'bg-red-50/95 border-red-100 text-red-800' :
              t.type === 'warning' ? 'bg-amber-50/95 border-amber-100 text-amber-800' :
              'bg-blue-50/95 border-blue-100 text-blue-800'
            }`}
          >
            {t.type === 'success' && <CheckCircle className="w-4.5 h-4.5 text-emerald-600 shrink-0" />}
            {t.type === 'error' && <XCircle className="w-4.5 h-4.5 text-red-600 shrink-0" />}
            {t.type === 'warning' && <AlertCircle className="w-4.5 h-4.5 text-amber-600 shrink-0" />}
            {t.type === 'info' && <Info className="w-4.5 h-4.5 text-blue-600 shrink-0" />}
            
            <span className="flex-1 leading-normal text-neutral-800 font-bold">{t.message}</span>
            
            <button
              onClick={() => removeToast(t.id)}
              className="ml-4 hover:opacity-75 cursor-pointer text-neutral-400 hover:text-neutral-600 shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
