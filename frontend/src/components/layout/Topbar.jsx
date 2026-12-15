import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import NotificationsPopover from '../../shared/ui/NotificationsPopover';
import { Menu, BellRing, Bell, Calendar, Clock, User, LogOut, ChevronDown } from 'lucide-react';
import { useLocation, Link, useNavigate } from 'react-router-dom';

const formatDate = () => {
  const date = new Date().toLocaleDateString('es-ES', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
  return date.charAt(0).toUpperCase() + date.slice(1);
};

const formatTime = () =>
  new Date().toLocaleTimeString('es-BO', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });

const Topbar = ({ onMenuClick }) => {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [currentDate] = useState(formatDate);
  const [currentTime, setCurrentTime] = useState(formatTime);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ top: 48, right: 16 });
  const buttonRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(formatTime()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleToggleNotif = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPopoverPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(8, Math.round(window.innerWidth - rect.right)),
      });
    }
    setIsNotifOpen((prev) => !prev);
  };

  const handleLogout = async () => {
    setIsProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const getPageTitle = () => {
    if (location.pathname.startsWith('/inventario')) {
      if (location.pathname.endsWith('/fardos')) return 'Control de Fardos';
      if (location.pathname.endsWith('/proveedores')) return 'Directorio de Proveedores';
      return 'Inventario';
    }
    const titles = {
      '/dashboard': 'Panel de Control',
      '/ventas': 'Módulo de Ventas',
      '/alquileres': 'Módulo de Alquileres',
      '/finanzas': 'Flujo de Caja y Gastos',
      '/reportes': 'Reportes y Analíticas',
      '/configuracion': 'Ajustes del Sistema',
    };
    return titles[location.pathname] || 'Administración';
  };

  return (
    <header className="h-11 bg-white border-b border-neutral-200/80 flex items-center justify-between px-4 lg:px-6 shrink-0 font-sans select-none relative z-50">
      {/* Left items */}
      <div className="flex items-center space-x-3">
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
          <div className="hidden sm:flex items-center gap-2 text-[10px] text-neutral-400 font-medium">
            <div className="flex items-center gap-1">
              <Calendar size={11} />
              <span>{currentDate}</span>
            </div>
            <span className="text-neutral-300">·</span>
            <div className="flex items-center gap-1">
              <Clock size={11} />
              <span className="font-mono font-semibold text-neutral-500">{currentTime}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right items */}
      <div className="flex items-center space-x-3">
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
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-black font-mono leading-none ring-2 ring-white shadow-md pointer-events-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <NotificationsPopover
            isOpen={isNotifOpen}
            onClose={() => setIsNotifOpen(false)}
            position={popoverPos}
          />
        </div>

        {/* User profile card & Dropdown menu */}
        <div className="relative border-l border-neutral-200 pl-3">
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            className="flex items-center space-x-2.5 px-2.5 py-1 rounded-xl bg-[#1c1c1c] border border-neutral-800 hover:bg-neutral-900 transition-all cursor-pointer shadow-2xs group text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-[#E31E24]/20 border border-[#E31E24]/30 flex items-center justify-center text-[#E31E24] font-black text-xs shrink-0">
              {user?.nombre_completo?.charAt(0) || 'A'}
            </div>
            <div className="hidden sm:block min-w-0 pr-0.5">
              <p className="text-xs font-bold text-white truncate leading-tight group-hover:text-rose-400 transition-colors">
                {user?.nombre_completo || 'Admin Gianna'}
              </p>
              <p className="text-[10px] text-neutral-400 font-medium truncate leading-tight mt-0.5">
                {user?.correo || 'admin@admin.com'}
              </p>
            </div>
            <ChevronDown size={13} className="text-neutral-400 hidden sm:block ml-1" />
          </button>

          {isProfileOpen && (
            <>
              <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setIsProfileOpen(false)} />
              <div className="absolute right-0 top-full mt-2 w-56 bg-[#1c1c1c] text-white border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150 p-2 font-sans select-none">
                <div className="p-2.5 border-b border-neutral-800 flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#E31E24]/25 border border-[#E31E24]/40 flex items-center justify-center text-[#E31E24] font-black text-xs shrink-0">
                    {user?.nombre_completo?.charAt(0) || 'A'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{user?.nombre_completo || 'Admin Gianna'}</p>
                    <p className="text-[10px] text-neutral-400 truncate">{user?.correo || 'admin@admin.com'}</p>
                  </div>
                </div>
                <div className="py-1 space-y-0.5">
                  <Link
                    to="/perfil"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-300 hover:text-white hover:bg-neutral-800/80 transition-colors"
                  >
                    <User size={15} className="text-neutral-400" />
                    <span>Ver Mi Perfil</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center space-x-2 w-full px-3 py-2 rounded-xl text-xs font-bold text-rose-400 hover:text-white hover:bg-rose-600/80 transition-colors cursor-pointer"
                  >
                    <LogOut size={15} />
                    <span>Cerrar Sesión</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
