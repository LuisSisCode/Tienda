/**
 * Hooks de TanStack Query para el módulo Reportes.
 * Los hooks legacy (useReporteVentas, etc.) se mantienen intactos.
 * Los hooks v2 usan el nuevo endpoint que devuelve el JSON exacto
 * que cada Tab necesita (KPIs+variacion%, donuts, curva, tabla).
 */
import { useQuery } from '@tanstack/react-query';
import api from '../../../services/http/api';

// ── Claves de caché ────────────────────────────────────────────────────────────
export const reportesKeys = {
  all:       ['reportes'],
  // Legacy
  ventas:    (params) => ['reportes', 'ventas', params],
  inventario:(params) => ['reportes', 'inventario', params],
  alquileres:(params) => ['reportes', 'alquileres', params],
  finanzas:  (params) => ['reportes', 'finanzas', params],
  // v2
  resumenV2:      (params) => ['reportes', 'v2', 'resumen', params],
  ventasV2:       (params) => ['reportes', 'v2', 'ventas', params],
  alquileresV2:   (params) => ['reportes', 'v2', 'alquileres', params],
  financieroV2:   (params) => ['reportes', 'v2', 'financiero', params],
  productosV2:    (params) => ['reportes', 'v2', 'productos', params],
};

// ── Hooks Legacy (sin cambios) ─────────────────────────────────────────────────
export const useReporteVentas = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.ventas(params),
    queryFn:  () => api.reportes.ventas(params).then((r) => r.data),
    enabled:  Object.keys(params).length > 0,
  });

export const useReporteInventario = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.inventario(params),
    queryFn:  () => api.reportes.inventario(params).then((r) => r.data),
    enabled:  Object.keys(params).length > 0,
  });

export const useReporteAlquileres = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.alquileres(params),
    queryFn:  () => api.reportes.alquileres(params).then((r) => r.data),
    enabled:  Object.keys(params).length > 0,
  });

export const useReporteFinanzas = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.finanzas(params),
    queryFn:  () => api.reportes.finanzas(params).then((r) => r.data),
    enabled:  Object.keys(params).length > 0,
  });

// ── Hook v2: Reporte de Resumen / Dashboard Ejecutivo ───────────────────────────
/**
 * useReporteResumenV2
 *
 * Conecta ResumenTab con el endpoint GET /admin/reportes/v2/resumen.
 */
export const useReporteResumenV2 = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.resumenV2(params),
    queryFn:  () =>
      api.reportes.getResumenV2(params).then((r) => r.data?.data ?? r.data),
    enabled:    true,
    staleTime:  1000 * 60 * 2, // 2 minutos
    retry:      1,
  });

// ── Hook v2: Reporte de Ventas ─────────────────────────────────────────────────
/**
 * useReporteVentasV2
 *
 * Conecta VentasTab con el endpoint GET /admin/reportes/v2/ventas.
 */
export const useReporteVentasV2 = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.ventasV2(params),
    queryFn:  () =>
      api.reportes.getVentasV2(params).then((r) => r.data?.data ?? r.data),
    enabled:    true,
    staleTime:  1000 * 60 * 2, // 2 minutos
    retry:      1,
  });

// ── Hook v2: Reporte de Alquileres ──────────────────────────────────────────────
/**
 * useReporteAlquileresV2
 *
 * Conecta AlquileresTab con el endpoint GET /admin/reportes/v2/alquileres.
 */
export const useReporteAlquileresV2 = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.alquileresV2(params),
    queryFn:  () =>
      api.reportes.getAlquileresV2(params).then((r) => r.data?.data ?? r.data),
    enabled:    true,
    staleTime:  1000 * 60 * 2, // 2 minutos
    retry:      1,
  });

// ── Hook v2: Reporte Financiero / P&L ───────────────────────────────────────────
/**
 * useReporteFinancieroV2
 *
 * Conecta FinancieroTab con el endpoint GET /admin/reportes/v2/financiero.
 */
export const useReporteFinancieroV2 = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.financieroV2(params),
    queryFn:  () =>
      api.reportes.getFinancieroV2(params).then((r) => r.data?.data ?? r.data),
    enabled:    true,
    staleTime:  1000 * 60 * 2, // 2 minutos
    retry:      1,
  });

// ── Hook v2: Reporte de Productos ───────────────────────────────────────────────
/**
 * useReporteProductosV2
 *
 * Conecta ProductosTab con el endpoint GET /admin/reportes/v2/productos.
 */
export const useReporteProductosV2 = (params = {}) =>
  useQuery({
    queryKey: reportesKeys.productosV2(params),
    queryFn:  () =>
      api.reportes.getProductosV2(params).then((r) => r.data?.data ?? r.data),
    enabled:    true,
    staleTime:  0, // siempre datos frescos
    retry:      1,
  });

