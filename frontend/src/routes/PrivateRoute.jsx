import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Spinner from '../shared/ui/Spinner';

const PrivateRoute = ({ children, modulo, permiso = 'puede_ver', adminOnly = false, noLoadingFallback = false, redirectTo = '/admin/dashboard' }) => {
  const { user = null, loading = false } = useAuth() || {};

  if (loading) {
    // Las rutas internas ya tienen el auth resuelto por el PrivateRoute externo.
    // Usar noLoadingFallback=true en ellas evita el parpadeo de pantalla blanca.
    if (noLoadingFallback) return null;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-50 text-neutral-500 font-sans">
        <Spinner size="lg" className="mb-4" />
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
          Cargando panel administrativo...
        </span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  if (adminOnly) {
    const isAdmin = user?.roles?.some(r => {
      const roleName = typeof r === 'string' ? r : (r?.nombre || '');
      return roleName.toLowerCase() === 'administrador';
    });
    if (!isAdmin) {
      return <Navigate to={redirectTo} replace />;
    }
  }

  if (modulo) {
    if (typeof user?.hasPermission !== 'function' || !user.hasPermission(modulo, permiso)) {
      return <Navigate to={redirectTo} replace />;
    }
  }

  return children;
};

export default PrivateRoute;
