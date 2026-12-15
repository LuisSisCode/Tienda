import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useNotifications, resolveAdminLink } from '../../context/NotificationsContext';
import {
  Bell,
  CheckCheck,
  Check,
  Trash2,
  CalendarClock,
  Clock,
  PackageSearch,
  PackageX,
  Vault,
  AlertTriangle,
  FileX,
  RotateCcw,
  ChevronRight,
  Info
} from 'lucide-react';

const NotificationsPopover = ({ isOpen, onClose, position }) => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    markAsRead,
    toggleReadStatus,
    markAllAsRead,
    dismissNotification,
    clearAllNotifications,
    restoreNotifications
  } = useNotifications();

  const [categoryFilter, setCategoryFilter] = useState('todas');

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'alquiler_expired':
        return (
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0 shadow-2xs">
            <CalendarClock size={15} />
          </div>
        );
      case 'alquiler_warning':
        return (
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
            <Clock size={15} />
          </div>
        );
      case 'stock_out':
        return (
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0 shadow-2xs">
            <PackageX size={15} />
          </div>
        );
      case 'stock_low':
        return (
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0 shadow-2xs">
            <PackageSearch size={15} />
          </div>
        );
      case 'caja_opening':
        return (
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0 shadow-2xs">
            <Vault size={15} />
          </div>
        );
      case 'caja_alert':
        return (
          <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs animate-pulse">
            <AlertTriangle size={15} />
          </div>
        );
      case 'caja_closure':
        return (
          <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
            <Vault size={15} />
          </div>
        );
      case 'venta_annulled':
        return (
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0 shadow-2xs">
            <FileX size={15} />
          </div>
        );
      case 'venta_returned':
        return (
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0 shadow-2xs">
            <RotateCcw size={15} />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-xl bg-neutral-100 text-neutral-600 border border-neutral-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Info size={15} />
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

  const filteredNotifs = notifications.filter((n) => {
    if (categoryFilter === 'todas') return true;
    if (categoryFilter === 'unread') return !n.read;
    return n.category === categoryFilter;
  });

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] pointer-events-auto font-sans select-none">
      {/* Telón transparente para cerrar al hacer clic fuera */}
      <div 
        className="fixed inset-0 bg-transparent" 
        onClick={onClose} 
      />

      {/* Tarjeta Flotante Desplegable Justo Debajo del Botón de Campana */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          top: `${position?.top ?? 52}px`,
          right: `${position?.right ?? 16}px`
        }}
        className="fixed w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white border border-neutral-200/90 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-[100000]"
      >
        {/* Encabezado Limpio y Compacto */}
        <div className="px-4 py-3 bg-white border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <h3 className="text-sm font-extrabold text-neutral-900 tracking-tight">Notificaciones</h3>
            {unreadCount > 0 ? (
              <span className="bg-[#E31E24] text-white text-[10px] font-black px-1.5 py-0.5 rounded-full shadow-2xs">
                {unreadCount}
              </span>
            ) : (
              <span className="text-[11px] text-neutral-400 font-medium">Al día</span>
            )}
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="text-[11px] font-bold text-neutral-500 hover:text-blue-600 flex items-center space-x-1 transition-colors cursor-pointer"
              title="Marcar todas como leídas"
            >
              <CheckCheck size={13} />
              <span>Marcar leídas</span>
            </button>
          )}
        </div>

        {/* Barra de Filtros Rápidos */}
        <div className="flex items-center space-x-1 px-3 py-2 bg-neutral-50/80 border-b border-neutral-100 text-[11px] overflow-x-auto no-scrollbar">
          {[
            { id: 'todas', label: 'Todas' },
            { id: 'unread', label: 'No leídas' },
            { id: 'ventas', label: 'Ventas' },
            { id: 'alquileres', label: 'Alquileres' },
            { id: 'inventario', label: 'Stock' },
            { id: 'caja', label: 'Caja' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'bg-neutral-900 text-white shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-800 hover:bg-neutral-200/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lista de Alertas */}
        <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100 custom-scrollbar">
          {filteredNotifs.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-2xl bg-neutral-100 text-neutral-400 flex items-center justify-center border border-neutral-200">
                <Bell size={18} />
              </div>
              <p className="text-xs font-bold text-neutral-700">Sin notificaciones pendientes</p>
              <p className="text-[10px] text-neutral-400 max-w-xs mx-auto">
                No se detectan alertas críticas en esta sección.
              </p>
            </div>
          ) : (
            filteredNotifs.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleNotificationClick(notif)}
                className={`p-3 flex items-start space-x-3 transition-colors cursor-pointer group ${
                  notif.read ? 'bg-white opacity-70 hover:bg-neutral-50' : 'bg-blue-50/40 hover:bg-blue-50/70'
                }`}
              >
                {getNotificationIcon(notif.type)}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between space-x-1">
                    <h4 className={`text-xs truncate leading-snug transition-colors ${notif.read ? 'font-semibold text-neutral-600' : 'font-bold text-neutral-900 group-hover:text-blue-600'}`}>
                      {notif.title}
                    </h4>
                    {!notif.read && (
                      <span className="w-2 h-2 rounded-full bg-[#E31E24] shrink-0 shadow-2xs" />
                    )}
                  </div>
                  <p className={`text-[11px] mt-0.5 leading-snug break-words ${notif.read ? 'text-neutral-400' : 'text-neutral-600'}`}>
                    {notif.message}
                  </p>
                  <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-neutral-100/60 text-[10px]">
                    <span className="text-neutral-400 font-mono font-medium">
                      {new Date(notif.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-blue-600 font-bold flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span>Ver detalle</span>
                      <ChevronRight size={12} className="ml-0.5" />
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-0.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleReadStatus(notif.id);
                    }}
                    title={notif.read ? "Marcar como no leída" : "Marcar como leída"}
                    className={`p-1 rounded-lg transition-all cursor-pointer ${
                      notif.read
                        ? 'text-emerald-600 hover:bg-emerald-50'
                        : 'text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50'
                    }`}
                  >
                    <Check size={13} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissNotification(notif.id);
                    }}
                    title="Descartar"
                    className="text-neutral-300 hover:text-rose-600 hover:bg-rose-50 rounded-lg p-1 transition-all cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pie de Página con Acciones Globales */}
        {filteredNotifs.length > 0 && (
          <div className="px-3.5 py-2.5 bg-neutral-50/90 border-t border-neutral-100 flex items-center justify-between text-xs">
            <span className="text-[10px] font-semibold text-neutral-400">
              {filteredNotifs.length} {filteredNotifs.length === 1 ? 'notificación' : 'notificaciones'}
            </span>
            <button
              type="button"
              onClick={clearAllNotifications}
              className="inline-flex items-center space-x-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
            >
              <Trash2 size={12} />
              <span>Limpiar todo</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default NotificationsPopover;
