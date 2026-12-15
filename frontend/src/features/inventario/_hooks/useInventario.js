/**
 * Hooks de TanStack Query para el módulo Inventario.
 *
 * Reemplaza el patrón manual useState + useEffect de InventarioPage
 * con caché automática, deduplicación de peticiones e invalidación declarativa.
 *
 * Query keys siguen la convención de arrays jerárquicos para facilitar
 * invalidaciones selectivas:
 *   ['inventario', 'productos']           → lista completa
 *   ['inventario', 'producto', id]        → detalle de un producto
 *   ['inventario', 'categorias']          → árbol de categorías
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../../services/http/api';

// ─── Query Keys ──────────────────────────────────────────────────────────────

export const inventarioKeys = {
  all: ['inventario'],
  productos: (params) => ['inventario', 'productos', params],
  producto: (id) => ['inventario', 'producto', id],
  categorias: () => ['inventario', 'categorias'],
  marcas: () => ['inventario', 'marcas'],
};

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * Lista productos con filtros y paginación.
 * @param {Object} params - { buscar, categoria_id, estado, page, per_page }
 */
export const useProductos = (params = {}) =>
  useQuery({
    queryKey: inventarioKeys.productos(params),
    queryFn: () => api.inventario.productos.listar(params).then((r) => r.data),
    staleTime: 30_000,
  });

/**
 * Detalle de un producto por ID.
 * @param {number|null} id
 */
export const useProducto = (id) =>
  useQuery({
    queryKey: inventarioKeys.producto(id),
    queryFn: () => api.inventario.productos.obtener(id).then((r) => r.data),
    enabled: !!id,
  });

/**
 * Árbol de categorías de inventario.
 * Datos que cambian poco → staleTime de 5 minutos.
 */
export const useCategorias = () =>
  useQuery({
    queryKey: inventarioKeys.categorias(),
    queryFn: () => api.inventario.categorias.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

/**
 * Lista de marcas.
 */
export const useMarcas = () =>
  useQuery({
    queryKey: inventarioKeys.marcas(),
    queryFn: () => api.inventario.marcas.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

// ─── Mutations ────────────────────────────────────────────────────────────────

/**
 * Crear producto. Invalida la lista al tener éxito.
 */
export const useCrearProducto = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.inventario.productos.crear(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: inventarioKeys.all }),
  });
};

/**
 * Actualizar producto. Invalida lista y detalle al tener éxito.
 */
export const useActualizarProducto = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) =>
      api.inventario.productos.actualizar(id, data).then((r) => r.data),
    onSuccess: (_result, { id }) => {
      qc.invalidateQueries({ queryKey: inventarioKeys.all });
      qc.invalidateQueries({ queryKey: inventarioKeys.producto(id) });
    },
  });
};

/**
 * Eliminar producto.
 */
export const useEliminarProducto = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.inventario.productos.eliminar(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: inventarioKeys.all }),
  });
};
