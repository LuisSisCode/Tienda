import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import PrivateRoute from './PrivateRoute';

// ── Web Layout ──────────────────────────────────────────────────────────────
import WebLayout from '../web/layouts/WebLayout';
import InicioPage    from '../web/pages/InicioPage';
import CatalogoPage  from '../web/pages/CatalogoPage';
import NosotrosPage  from '../web/pages/NosotrosPage';
import ContactoPage  from '../web/pages/ContactoPage';
import UbicacionPage from '../web/pages/UbicacionPage';
import ProductoPage  from '../web/pages/ProductoPage';
import CarritoPage   from '../web/pages/CarritoPage';
import PedidoConfirmadoPage from '../web/pages/PedidoConfirmadoPage';

// ── Admin Layouts ───────────────────────────────────────────────────────────
import AppLayout  from '../shared/components/layout/AppLayout';
import AuthLayout from '../shared/components/layout/AuthLayout';

// ── Admin Auth Pages ────────────────────────────────────────────────────────
import LoginPage          from '../features/auth/LoginPage';
import ForgotPasswordPage from '../features/auth/ForgotPasswordPage';
import ChangePasswordPage from '../features/auth/ChangePasswordPage';
import MfaVerifyPage      from '../features/auth/MfaVerifyPage';

// ── Admin Protected Pages ───────────────────────────────────────────────────
import DashboardPage     from '../features/dashboard/DashboardPage';
import InventarioPage    from '../features/inventario/InventarioPage';
import VentasPage        from '../features/ventas/VentasPage';
import VentaPOSPage      from '../features/ventas/VentaPOSPage';
import AlquileresPage    from '../features/alquileres/AlquileresPage';
import FinanzasPage      from '../features/finanzas/FinanzasPage';
import ReportesPage      from '../features/reportes/ReportesPage';
import ComprasPage       from '../features/compras/ComprasPage';
import ConfiguracionPage from '../features/configuracion/ConfiguracionPage';
import CajaPage          from '../features/caja/CajaPage';
import ProfilePage       from '../features/auth/ProfilePage';

const AppRoutes = () => {
  return (
    <Routes>
      {/* ── Sitio Público ─────────────────────────────────────────────────── */}
      <Route element={<WebLayout />}>
        <Route index element={<InicioPage />} />
        <Route path="catalogo"          element={<CatalogoPage />} />
        <Route path="nosotros"          element={<NosotrosPage />} />
        <Route path="contacto"          element={<ContactoPage />} />
        <Route path="ubicacion"         element={<UbicacionPage />} />
        <Route path="producto/:id"      element={<ProductoPage />} />
        <Route path="carrito"           element={<CarritoPage />} />
        <Route path="pedido-confirmado" element={<PedidoConfirmadoPage />} />
      </Route>

      {/* ── Redirecciones de compatibilidad ───────────────────────────────── */}
      <Route path="/login" element={<Navigate to="/admin/login" replace />} />
      <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />

      {/* ── Panel de Administración (/admin/*) ────────────────────────────── */}

      {/* Auth */}
      <Route
        path="/admin/login"
        element={<AuthLayout><LoginPage /></AuthLayout>}
      />
      <Route
        path="/admin/auth/forgot-password"
        element={<AuthLayout><ForgotPasswordPage /></AuthLayout>}
      />
      <Route
        path="/admin/auth/verify-email"
        element={<Navigate to="/admin/login" replace />}
      />
      <Route
        path="/admin/auth/change-password"
        element={<AuthLayout><ChangePasswordPage /></AuthLayout>}
      />
      <Route
        path="/admin/auth/mfa/register"
        element={<Navigate to="/admin/auth/mfa/verify" replace />}
      />
      <Route
        path="/admin/auth/mfa/verify"
        element={<AuthLayout><MfaVerifyPage /></AuthLayout>}
      />

      {/* Rutas protegidas bajo /admin */}
      <Route
        path="/admin"
        element={<PrivateRoute><AppLayout /></PrivateRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="perfil"    element={<PrivateRoute noLoadingFallback><ProfilePage /></PrivateRoute>} />

        <Route path="inventario">
          <Route index element={<Navigate to="gestion" replace />} />
          <Route path="gestion"    element={<InventarioPage />} />
          <Route path=":categorySlug" element={<InventarioPage />} />
          <Route path=":categorySlug/:subCategorySlug" element={<InventarioPage />} />
        </Route>

        <Route path="ventas">
          <Route index element={<PrivateRoute modulo="Ventas" permiso="puede_ver" noLoadingFallback><VentasPage /></PrivateRoute>} />
          <Route path="pos"  element={<PrivateRoute modulo="Ventas" permiso="puede_crear" noLoadingFallback><VentaPOSPage /></PrivateRoute>} />
          <Route path="caja" element={<Navigate to="/admin/caja" replace />} />
        </Route>

        <Route path="caja"     element={<PrivateRoute modulo="Ventas" permiso="puede_ver" noLoadingFallback><CajaPage /></PrivateRoute>} />
        <Route path="compras"  element={<PrivateRoute modulo="Compras" permiso="puede_ver" noLoadingFallback><ComprasPage /></PrivateRoute>} />
        <Route path="alquileres" element={<AlquileresPage />} />

        <Route path="finanzas">
          <Route index element={<Navigate to="financiero" replace />} />
          <Route path=":tab" element={<PrivateRoute adminOnly={true} noLoadingFallback><FinanzasPage /></PrivateRoute>} />
        </Route>

        <Route path="reportes">
          <Route index element={<Navigate to="resumen" replace />} />
          <Route path=":tab" element={<PrivateRoute adminOnly={true} noLoadingFallback><ReportesPage /></PrivateRoute>} />
        </Route>

        <Route path="configuracion">
          <Route index element={<Navigate to="tienda" replace />} />
          <Route path=":configTab" element={<PrivateRoute adminOnly={true} noLoadingFallback><ConfiguracionPage /></PrivateRoute>} />
          <Route path="auditoria" element={<Navigate to="/admin/configuracion/auditoria/transacciones" replace />} />
          <Route path="auditoria/:tab" element={<PrivateRoute adminOnly={true} noLoadingFallback><ConfiguracionPage /></PrivateRoute>} />
        </Route>
      </Route>

      {/* ── Catch-all ─────────────────────────────────────────────────────── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default AppRoutes;
