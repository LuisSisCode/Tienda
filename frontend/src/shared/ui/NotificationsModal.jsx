import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useNotifications, resolveAdminLink } from '../../context/NotificationsContext';
import {
  Bell,
  CheckCheck,
  Check,
  Trash2,
  X,
  CalendarClock,
  Clock,
  PackageSearch,
  PackageX,
  Vault,
  AlertTriangle,
  FileX,
  RotateCcw,
  ChevronRight,
  Sparkles,
  RefreshCw,
  Info,
  ExternalLink
} from 'lucide-react';

const NotificationsModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    loading,
    evaluateNotifications,
    restoreNotifications,
    markAsRead,
    toggleReadStatus,
    markAllAsRead,
    dismissNotification,
    clearAllNotifications
  } = useNotifications();

  const [categoryFilter, setCategoryFilter] = useState('todas');

  if (!isOpen) return null;

  const filteredNotifs = notifications.filter((n) => {
    if (categoryFilter === 'todas') return true;
    if (categoryFilter === 'unread') return !n.read;
    return n.category === categoryFilter;
  });

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'alquiler_expired':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
            <CalendarClock size={20} />
          </div>
        );
      case 'alquiler_warning':
        return (
          <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Clock size={20} />
          </div>
        );
      case 'stock_out':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
            <PackageX size={20} />
          </div>
        );
      case 'stock_low':
        return (
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
            <PackageSearch size={20} />
          </div>
        );
      case 'caja_opening':
        return (
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Vault size={20} />
          </div>
        );
      case 'caja_alert':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 border border-rose-300 flex items-center justify-center shrink-0 shadow-2xs animate-pulse">
            <AlertTriangle size={20} />
          </div>
        );
      case 'caja_closure':
        return (
          <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-600 border border-purple-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Vault size={20} />
          </div>
        );
      case 'venta_annulled':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
            <FileX size={20} />
          </div>
        );
      case 'venta_returned':
        return (
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
            <RotateCcw size={20} />
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 rounded-2xl bg-neutral-100 text-neutral-600 border border-neutral-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Info size={20} />
          </div>
        );
    }
  };

  const handleNotificationClick = (notif) => {
    markAsRead(notif.id);
    const targetLink = resolveAdminLink(notif.link, notif);
    if (targetLink) {
      navigate(targetLink);
      onClose();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-neutral-900/60 backdrop-blur-sm animate-fade-in font-sans select-none">
      {/* Fondo de cierre */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Diálogo Modal de Notificaciones */}
      <div className="relative bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-neutral-100 overflow-hidden z-[100000] flex flex-col max-h-[85vh]">
        {/* Encabezado del Diálogo */}
        <div className="p-4 bg-neutral-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-black tracking-wide uppercase">Centro de Alertas y Notificaciones</h3>
            <p className="text-[11px] text-neutral-400 font-medium">
              {unreadCount > 0 ? `${unreadCount} notificaciones sin leer` : 'No hay notificaciones sin leer'}
            </p>
          </div>

          <div className="flex items-center space-x-1">
            <button
              onClick={restoreNotifications}
              disabled={loading}
              title="Restaurar y refrescar alertas"
              className="p-2 text-neutral-400 hover:text-white rounded-xl hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-neutral-400 hover:text-white rounded-xl hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Pestañas de Filtro */}
        <div className="flex items-center space-x-1.5 p-2 bg-neutral-50 border-b border-neutral-200/80 text-xs shrink-0 overflow-x-auto">
          {[
            { id: 'todas', label: 'Todas' },
            { id: 'unread', label: 'No leídas' },
            { id: 'ventas', label: 'Ventas' },
            { id: 'alquileres', label: 'Alquileres' },
            { id: 'inventario', label: 'Stock' },
            { id: 'caja', label: 'Cajas' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'bg-neutral-900 text-white shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-800 hover:bg-neutral-200/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Cuerpo del Diálogo con scroll */}
        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 p-2 space-y-1">
          {filteredNotifs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-neutral-100 text-neutral-400 flex items-center justify-center border border-neutral-200">
                <Bell size={24} />
              </div>
              <div>
                <p className="text-sm font-bold text-neutral-800">Sin notificaciones en esta categoría</p>
                <p className="text-xs text-neutral-400 max-w-xs mx-auto mt-1">
                  Todas las alertas de ventas, alquileres, stock y turnos de caja están al día.
                </p>
                <button
                  onClick={restoreNotifications}
                  className="mt-3 px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold rounded-xl text-xs transition-colors cursor-pointer inline-flex items-center space-x-1.5"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  <span>Restaurar alertadores</span>
                </button>
              </div>
            </div>
          ) : (
            filteredNotifs.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleNotificationClick(notif)}
                className={`p-3.5 rounded-2xl flex items-start space-x-3 transition-all cursor-pointer group ${
                  notif.read ? 'bg-white hover:bg-neutral-50 border border-transparent' : 'bg-blue-50/50 hover:bg-blue-50 border border-blue-100/80 shadow-2xs'
                }`}
              >
                {getNotificationIcon(notif.type)}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-neutral-900 truncate group-hover:text-blue-600 transition-colors">
                      {notif.title}
                    </h4>
                    {!notif.read && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                        Nuevo
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-neutral-600 mt-1 leading-relaxed break-words">
                    {notif.message}
                  </p>

                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-neutral-100 text-[11px]">
                    <span className="text-neutral-400 font-mono font-medium">
                      {new Date(notif.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-blue-600 font-bold flex items-center space-x-1 group-hover:underline">
                      <span>Ir al módulo</span>
                      <ExternalLink size={12} />
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-1 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (toggleReadStatus) {
                        toggleReadStatus(notif.id);
                      } else {
                        markAsRead(notif.id);
                      }
                    }}
                    title={notif.read ? "Marcar como no leída" : "Marcar como leída"}
                    className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                      notif.read
                        ? 'text-emerald-600 hover:bg-emerald-50'
                        : 'text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50'
                    }`}
                  >
                    <Check size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissNotification(notif.id);
                    }}
                    title="Descartar notificación"
                    className="text-neutral-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl p-1.5 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pie del Diálogo Modal */}
        {filteredNotifs.length > 0 && (
          <div className="p-3.5 bg-neutral-50 border-t border-neutral-200/80 flex items-center justify-between text-xs shrink-0">
            <button
              onClick={markAllAsRead}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white border border-neutral-200 text-neutral-700 font-bold hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <CheckCheck size={15} className="text-blue-600" />
              <span>Marcar todas leídas</span>
            </button>
            <button
              onClick={clearAllNotifications}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Limpiar todas</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default NotificationsModal;
