import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/http/api';
import CashRegisterIcon from '../../shared/components/icons/CashRegisterIcon';
import {
  LayoutDashboard,
  Shirt,
  ShoppingCart,
  CalendarRange,
  Banknote,
  FileBarChart2,
  ShieldCheck,
  Settings,
  LogOut,
  X
} from 'lucide-react';

const Sidebar = ({ isMobileOpen, setIsMobileOpen }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = user?.roles?.some(r => typeof r === 'string' && r.toLowerCase() === 'administrador');

  const [inventarios, setInventarios] = useState([]);

  useEffect(() => {
    const fetchInventarios = async () => {
      try {
        const response = await api.get('/inventarios', { params: { activo: 'all' } });
        if (response.data?.success) {
          setInventarios(response.data.data);
        }
      } catch (error) {
        console.error('Error al cargar la lista de inventarios:', error);
      }
    };

    fetchInventarios();
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItemsRaw = [
    { path: '/dashboard', name: 'Dashboard', icon: LayoutDashboard, modulo: null },
    { 
      path: '/inventario', 
      name: 'Inventario', 
      icon: Shirt,
      modulo: 'Inventario',
      subItems: inventarios.map(inv => ({
        path: `/inventario/${inv.id}`,
        name: inv.nombre
      }))
    },
    { path: '/ventas', name: 'Ventas', icon: ShoppingCart, modulo: 'Ventas' },
    { path: '/alquileres', name: 'Alquileres', icon: CalendarRange, modulo: 'Alquileres' },
    { path: '/caja', name: 'Caja', icon: CashRegisterIcon, modulo: 'Ventas' },
    { path: '/finanzas', name: 'Finanzas', icon: Banknote, modulo: 'Finanzas' },
    { path: '/reportes', name: 'Reportes', icon: FileBarChart2, modulo: 'Reportes' },
    { path: '/auditoria', name: 'Auditoría', icon: ShieldCheck, modulo: 'Configuración' },
    { 
      path: '/configuracion', 
      name: 'Configuración', 
      icon: Settings,
      modulo: 'Configuración',
      subItems: [
        { path: '/configuracion/tienda', name: 'Datos Tienda' },
        { path: '/configuracion/usuarios', name: 'Gestión de Usuarios' },
        { path: '/configuracion/categorias', name: 'Categorías de Productos' },
        { path: '/configuracion/respaldo', name: 'Respaldo de BD' }
      ]
    },
  ];

  const navItems = navItemsRaw.filter(item => {
    if (item.adminOnly && !isAdmin) return false;
    if (!item.modulo) return true;
    if (typeof user?.hasPermission === 'function') {
      return user.hasPermission(item.modulo, 'puede_ver');
    }
    return false;
  });

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1b1b18] text-white font-sans select-none">
      {/* Brand Header */}
      <div className="p-6 border-b border-neutral-800 flex items-center justify-between shrink-0 bg-[#1b1b18]">
        <Link to="/dashboard" className="flex items-center space-x-3">
          {/* Logo oficial Sidebar */}
          <img 
            src="/icono-inicio.webp" 
            alt="GIANNA Moda" 
            className="w-20 h-20 object-cover rounded-full shadow-md border border-white/20 transition-transform hover:scale-105" 
          />
          <div>
            <h1 className="text-xs font-black tracking-wider text-white uppercase leading-none">GIANNA</h1>
            <span className="text-[8px] text-primary font-extrabold tracking-widest uppercase mt-0.5 block">MODA</span>
          </div>
        </Link>
        {/* Mobile close button */}
        <button 
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center hover:bg-neutral-800 text-neutral-400 hover:text-white transition-all cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto mt-6 px-4 space-y-1.5 custom-sidebar-scrollbar">
        {navItems.map((item) => {
          const isParentActive = location.pathname.startsWith(item.path);
          const Icon = item.icon;
          const hasSubItems = !!item.subItems;

          return (
            <div key={item.path} className="space-y-1.5">
              <Link
                to={item.path}
                onClick={() => !hasSubItems && setIsMobileOpen(false)}
                className={`flex items-center justify-between px-4 py-3.5 rounded-xl text-sm font-semibold transition-all group ${
                  isParentActive
                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.01]'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/40'
                }`}
              >
                <div className="flex items-center space-x-3.5">
                  <Icon size={16} className={isParentActive ? 'text-white' : 'text-neutral-400 group-hover:text-white'} />
                  <span>{item.name}</span>
                </div>
              </Link>

              {/* Render Submenu if parent is active */}
              {hasSubItems && isParentActive && (
                <div className="pl-6 pr-2 py-1 space-y-1 border-l border-neutral-800 ml-6">
                  {item.subItems.map((sub) => {
                    const isSubActive = location.pathname === sub.path;
                    return (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        onClick={() => setIsMobileOpen(false)}
                        className={`block px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                          isSubActive
                            ? 'bg-white/10 text-white font-bold'
                            : 'text-neutral-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {sub.name}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Subtle Sidebar Footer */}
      <div className="p-4 border-t border-neutral-800/80 bg-[#161616] shrink-0 text-center">
        <span className="text-[9px] font-bold text-neutral-500 tracking-wider uppercase">Gianna ERP v2.0</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (fixed) */}
      <aside className="hidden lg:block w-64 h-screen shrink-0 shadow-lg z-10 bg-[#1b1b18]">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm transition-opacity" 
            onClick={() => setIsMobileOpen(false)}
          />
          {/* Sidebar Drawer */}
          <div className="relative w-64 max-w-xs h-full z-50 shadow-2xl transition-transform animate-slide-in">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
