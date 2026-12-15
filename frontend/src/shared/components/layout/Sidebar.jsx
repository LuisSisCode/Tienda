import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/http/api';
import CashRegisterIcon from '../icons/CashRegisterIcon';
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
  X,
  LayoutGrid,
  DollarSign,
  TrendingUp,
  Sparkles,
  Tag,
  Heart,
  Footprints,
  ShoppingBag,
  Package,
  BookOpen,
  Store,
  Users,
  User,
  Database,
  ChevronDown,
  ChevronRight,
  Layers,
} from 'lucide-react';

const getSidebarSubIcon = (name = '') => {
  const n = name.toLowerCase();
  if (n.includes('faja')) return Sparkles;
  if (n.includes('colombian')) return Tag;
  if (n.includes('ropa brasilera') || n.includes('brasilera')) return Shirt;
  if (n.includes('lencer') || n.includes('brasier')) return Heart;
  if (n.includes('calzado') || n.includes('zapato')) return Footprints;
  if (n.includes('cartera') || n.includes('bolso')) return ShoppingBag;
  if (n.includes('vestido')) return Shirt;
  return Package;
};

const Sidebar = ({ isMobileOpen, setIsMobileOpen }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [inventarios, setInventarios] = useState([]);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [openMenus, setOpenMenus] = useState({
    '/admin/inventario': true,
    '/admin/finanzas': false,
    '/admin/configuracion': false,
  });

  useEffect(() => {
    if (location.pathname.startsWith('/admin/inventario')) {
      setOpenMenus(prev => ({ ...prev, '/admin/inventario': true }));
    } else if (location.pathname.startsWith('/admin/finanzas')) {
      setOpenMenus(prev => ({ ...prev, '/admin/finanzas': true }));
    } else if (location.pathname.startsWith('/admin/configuracion')) {
      setOpenMenus(prev => ({ ...prev, '/admin/configuracion': true }));
    }
  }, [location.pathname]);

  useEffect(() => {
    // Para el panel administrativo se listan todas las líneas (incluso si están ocultas de la web)
    api.inventario.inventarios.listar({ activo: 'all' })
      .then(res => {
        const items = res.data?.data || res.data || [];
        setInventarios(items);
      })
      .catch(err => {
        console.error("Error loading sidebar inventarios:", err);
      });
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  // Flat 4 sub-items under Reportes matching exact page tabs
  const reportesSubItems = [
    { path: '/admin/reportes/resumen', name: 'General', icon: LayoutGrid },
    { path: '/admin/reportes/ventas', name: 'Ventas', icon: ShoppingCart },
    { path: '/admin/reportes/alquileres', name: 'Alquileres', icon: CalendarRange },
    { path: '/admin/reportes/productos', name: 'Productos', icon: Shirt },
  ];

  const defaultCategories = [
    { id: '1', nombre: 'Fajas Brasileñas' },
    { id: '2', nombre: 'Vestidos de Gala' },
    { id: '3', nombre: 'Ropa Colombiana' },
  ];

  const navItemsRaw = [
    { path: '/admin/dashboard', name: 'Dashboard', icon: LayoutDashboard, modulo: null },
    {
      path: '/admin/inventario',
      name: 'Inventario',
      icon: Shirt,
      modulo: 'Inventario',
      subItems: (inventarios.length > 0 ? inventarios : defaultCategories).map(inv => ({
        path: `/admin/inventario/${inv.id}`,
        name: inv.nombre
      }))
    },
    { path: '/admin/ventas', name: 'Ventas', icon: ShoppingCart, modulo: 'Ventas' },
    { path: '/admin/alquileres', name: 'Alquileres', icon: CalendarRange, modulo: 'Alquileres' },
    { path: '/admin/caja', name: 'Caja', icon: CashRegisterIcon, modulo: 'Ventas' },
    { path: '/admin/compras', name: 'Compras', icon: ShoppingBag, modulo: 'Compras' },
    {
      path: '/admin/finanzas',
      name: 'Finanzas',
      icon: Banknote,
      modulo: 'Finanzas',
      subItems: [
        { path: '/admin/finanzas/financiero', name: 'Financiero', icon: DollarSign },
        { path: '/admin/finanzas/movimientos', name: 'Movimientos', icon: BookOpen },
        { path: '/admin/finanzas/categorias', name: 'Categoría', icon: Tag }
      ]
    },
    {
      path: '/admin/reportes',
      name: 'Reportes',
      icon: FileBarChart2,
      modulo: 'Reportes',
      customSubMenu: true,
    },
    {
      path: '/admin/configuracion',
      name: 'Configuración',
      icon: Settings,
      modulo: 'Configuración',
      subItems: [
        { path: '/admin/configuracion/tienda', name: 'Datos Tienda', icon: Store },
        { path: '/admin/configuracion/apariencia', name: 'Apariencia y Contenido', icon: Layers },
        { path: '/admin/configuracion/usuarios', name: 'Gestión de Usuarios', icon: Users },
        { path: '/admin/configuracion/categorias', name: 'Categorías de Productos', icon: Tag },
        { path: '/admin/configuracion/respaldo', name: 'Respaldo de BD', icon: Database },
        { path: '/admin/configuracion/auditoria', name: 'Auditoría', icon: ShieldCheck }
      ]
    },
  ];

  const isAdmin = user?.roles?.some(r => {
    const roleName = typeof r === 'string' ? r : (r?.nombre || '');
    return roleName.toLowerCase() === 'administrador';
  });

  const navItems = navItemsRaw.filter(item => {
    if (item.adminOnly && !isAdmin) return false;
    if (!isAdmin && (item.modulo === 'Finanzas' || item.modulo === 'Reportes' || item.modulo === 'Configuración')) {
      return false;
    }
    if (!item.modulo) return true;
    if (typeof user?.hasPermission === 'function') {
      return user.hasPermission(item.modulo, 'puede_ver');
    }
    return true;
  });

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1a1a1a] text-white font-sans select-none border-r border-neutral-800">
      {/* Brand Header */}
      <div className="p-5 border-b border-neutral-800 flex items-center justify-between shrink-0 bg-[#1a1a1a]">
        <Link to="/admin/dashboard" className="flex items-center space-x-3 group">
          <img
            src="/LogoG.svg"
            alt="GIANNA Moda Logo"
            className="w-10 h-10 object-contain transition-transform group-hover:scale-105 filter drop-shadow-[0_2px_8px_rgba(140,109,70,0.3)]"
          />
          <div>
            <h1 className="text-xs font-black tracking-wider text-white uppercase leading-none">GIANNA</h1>
            <span className="text-[9px] text-[#8C6D46] font-extrabold tracking-widest uppercase mt-0.5 block">MODA</span>
          </div>
        </Link>
        <button
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center hover:bg-neutral-800 text-neutral-400 hover:text-white transition-all cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto py-5 px-3 space-y-1.5 custom-sidebar-scrollbar">
        {navItems.map((item) => {
          const isParentActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
          const Icon = item.icon;

          // Special Flat Submenu for Reportes
          if (item.customSubMenu) {
            return (
              <div key={item.path} className="space-y-1 my-1 pt-1 border-t border-b border-neutral-800/60 pb-2">
                {/* Main "Reportes" Header Item */}
                <Link
                  to="/admin/reportes/resumen"
                  onClick={() => setIsMobileOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all group ${isParentActive
                      ? 'bg-gradient-to-r from-[#8C6D46] via-[#9e7c52] to-[#6E5430] text-white shadow-md shadow-[#8C6D46]/25 border border-[#8C6D46]/30'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-800/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon size={18} className={isParentActive ? 'text-white' : 'text-neutral-400 group-hover:text-white'} />
                    <span className="tracking-wide">{item.name}</span>
                  </div>
                </Link>

                {/* Flat Sub-menu Items under Reportes */}
                {isParentActive && (
                  <div className="pl-3 pr-1 py-1 space-y-1 border-l-2 border-[#8C6D46]/40 ml-4 animate-fade-in">
                    {reportesSubItems.map((sub) => {
                      const SubIcon = sub.icon;
                      const isExactSubActive = location.pathname === sub.path ||
                        location.pathname.startsWith(sub.path + '/') ||
                        (sub.path === '/admin/reportes/resumen' && location.pathname === '/admin/reportes');

                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          onClick={() => setIsMobileOpen(false)}
                          className={`flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all border ${isExactSubActive
                              ? 'bg-[#8C6D46]/20 text-[#E5D3BE] font-bold border-[#8C6D46]/40 shadow-xs'
                              : 'text-neutral-400 hover:text-white hover:bg-neutral-800/40 border-transparent'
                            }`}
                        >
                          <SubIcon size={16} className={isExactSubActive ? 'text-[#8C6D46]' : 'text-neutral-400'} />
                          <span>{sub.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          // Default Parent Sidebar Items
          const hasSubItems = !!item.subItems;
          const isOpen = openMenus[item.path] ?? isParentActive;

          if (hasSubItems) {
            return (
              <div key={item.path} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setOpenMenus(prev => ({ ...prev, [item.path]: !isOpen }))}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all group cursor-pointer ${isParentActive
                      ? 'bg-gradient-to-r from-[#8C6D46] via-[#9e7c52] to-[#6E5430] text-white shadow-md shadow-[#8C6D46]/25 border border-[#8C6D46]/30'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-800/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon size={18} className={isParentActive ? 'text-white' : 'text-neutral-400 group-hover:text-white'} />
                    <span className="tracking-wide">{item.name}</span>
                  </div>
                  {isOpen ? (
                    <ChevronDown size={14} className={isParentActive ? 'text-white/80' : 'text-neutral-400'} />
                  ) : (
                    <ChevronRight size={14} className={isParentActive ? 'text-white/80' : 'text-neutral-400'} />
                  )}
                </button>

                {/* Submenu for items like Inventario & Finanzas */}
                {isOpen && (
                  <div className="pl-3 pr-1 py-1 space-y-1 border-l-2 border-[#8C6D46]/40 ml-4 animate-fade-in">
                    {item.subItems.map((sub) => {
                      const isSubActive = location.pathname === sub.path || location.pathname.startsWith(sub.path + '/');
                      const SubItemIcon = sub.icon || getSidebarSubIcon(sub.name);

                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          onClick={() => setIsMobileOpen(false)}
                          className={`flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all border ${isSubActive
                              ? 'bg-[#8C6D46]/20 text-[#E5D3BE] font-bold border-[#8C6D46]/40 shadow-xs'
                              : 'text-neutral-400 hover:text-white hover:bg-neutral-800/40 border-transparent'
                            }`}
                        >
                          {SubItemIcon && <SubItemIcon size={16} className={isSubActive ? 'text-[#8C6D46]' : 'text-neutral-400'} />}
                          <span>{sub.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return (
            <div key={item.path} className="space-y-1">
              <Link
                to={item.path}
                onClick={() => setIsMobileOpen(false)}
                className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all group ${isParentActive
                    ? 'bg-gradient-to-r from-[#8C6D46] via-[#9e7c52] to-[#6E5430] text-white shadow-md shadow-[#8C6D46]/25 border border-[#8C6D46]/30'
                    : 'text-neutral-300 hover:text-white hover:bg-neutral-800/60'
                  }`}
              >
                <div className="flex items-center space-x-3">
                  <Icon size={18} className={isParentActive ? 'text-white' : 'text-neutral-400 group-hover:text-white'} />
                  <span className="tracking-wide">{item.name}</span>
                </div>
              </Link>
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer — User Profile Card & Dropup Menu */}
      <div className="p-3 border-t border-neutral-800/80 bg-[#161616] shrink-0 relative">
        {/* User Card Button */}
        <div className="relative">
          {isProfileOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-transparent"
                onClick={() => setIsProfileOpen(false)}
              />
              <div className="absolute bottom-full left-0 mb-2 w-full bg-[#1c1c1c] text-white border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2 duration-150 p-2 font-sans select-none">
                <div className="p-2 border-b border-neutral-800 flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#8C6D46]/25 border border-[#8C6D46]/40 flex items-center justify-center text-[#E5D3BE] font-black text-xs shrink-0">
                    {user?.nombre_completo?.charAt(0) || 'A'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{user?.nombre_completo || 'Admin Gianna'}</p>
                    <p className="text-[10px] text-neutral-400 truncate">{user?.correo || 'admin@admin.com'}</p>
                  </div>
                </div>

                <div className="py-1 space-y-0.5">
                  <Link
                    to="/admin/perfil"
                    onClick={() => {
                      setIsProfileOpen(false);
                      setIsMobileOpen(false);
                    }}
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

          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            className="w-full flex items-center justify-between p-2 rounded-xl bg-[#1f1f1f] border border-neutral-800/90 hover:bg-neutral-800/70 transition-all cursor-pointer shadow-xs group text-left"
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#8C6D46]/25 border border-[#8C6D46]/40 flex items-center justify-center text-[#E5D3BE] font-black text-xs shrink-0">
                {user?.nombre_completo?.charAt(0) || 'A'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate leading-tight group-hover:text-[#E5D3BE] transition-colors">
                  {user?.nombre_completo || 'Admin Gianna'}
                </p>
                <p className="text-[10px] text-neutral-400 font-medium truncate leading-tight mt-0.5">
                  {user?.correo || 'admin@admin.com'}
                </p>
              </div>
            </div>
            <ChevronDown size={14} className={`text-neutral-400 shrink-0 ml-1 transition-transform ${isProfileOpen ? 'rotate-180 text-white' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (fixed) */}
      <aside className="hidden lg:block w-64 h-screen shrink-0 shadow-lg z-10 bg-[#1a1a1a]">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-neutral-900/70 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="relative w-64 max-w-xs h-full z-50 shadow-2xl transition-transform animate-slide-in">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
