/**
 * Hooks de TanStack Query para el módulo Ventas.
 *
 * Cubre:
 *  - Lista de ventas (paginada, filtros)
 *  - Detalle de una venta
 *  - Crear venta (POS)
 *  - Revertir venta
 *  - Estado de caja (apertura / cierre)
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../../services/http/api';

// ─── Query Keys ──────────────────────────────────────────────────────────────

export const ventasKeys = {
  all: ['ventas'],
  lista: (params) => ['ventas', 'lista', params],
  detalle: (id) => ['ventas', 'detalle', id],
  caja: () => ['ventas', 'caja'],
  metodosPago: () => ['ventas', 'metodos-pago'],
};

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * Lista de ventas con paginación y filtros.
 * @param {Object} params - { buscar, fecha_inicio, fecha_fin, page, per_page }
 */
export const useVentas = (params = {}) =>
  useQuery({
    queryKey: ventasKeys.lista(params),
    queryFn: () => api.ventas.ventas.listar(params).then((r) => r.data),
  });

/**
 * Detalle de una venta por ID.
 * @param {number|null} id
 */
export const useVenta = (id) =>
  useQuery({
    queryKey: ventasKeys.detalle(id),
    queryFn: () => api.ventas.ventas.obtener(id).then((r) => r.data),
    enabled: !!id,
  });

/**
 * Estado y datos de la caja activa.
 */
export const useCajaEstado = () =>
  useQuery({
    queryKey: ventasKeys.caja(),
    queryFn: () => api.ventas.caja.obtenerEstado().then((r) => r.data),
    staleTime: 60_000,
  });

/**
 * Lista de métodos de pago disponibles.
 */
export const useMetodosPago = () =>
  useQuery({
    queryKey: ventasKeys.metodosPago(),
    queryFn: () => api.ventas.metodosPago.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

// ─── Mutations ────────────────────────────────────────────────────────────────

/**
 * Registrar una nueva venta (POS).
 * Invalida la lista de ventas y el estado de caja.
 */
export const useCrearVenta = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.ventas.ventas.crear(data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ventasKeys.all });
      qc.invalidateQueries({ queryKey: ventasKeys.caja() });
    },
  });
};

/**
 * Abrir caja.
 */
export const useAbrirCaja = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.ventas.caja.abrir(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ventasKeys.caja() }),
  });
};

/**
 * Cerrar caja.
 */
export const useCerrarCaja = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.ventas.caja.cerrar(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ventasKeys.caja() }),
  });
};
