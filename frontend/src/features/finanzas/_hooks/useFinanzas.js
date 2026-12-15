/**
 * Hooks de TanStack Query para el módulo Finanzas.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../../services/http/api';

export const finanzasKeys = {
  all: ['finanzas'],
  movimientos: (params) => ['finanzas', 'movimientos', params],
  balance: () => ['finanzas', 'balance'],
  categorias: () => ['finanzas', 'categorias'],
};

export const useMovimientos = (params = {}) =>
  useQuery({
    queryKey: finanzasKeys.movimientos(params),
    queryFn: () => api.finanzas.movimientos.listar(params).then((r) => r.data),
  });

export const useBalance = (params = {}) =>
  useQuery({
    queryKey: finanzasKeys.balance(),
    queryFn: () => api.finanzas.balance.obtener(params).then((r) => r.data),
    staleTime: 60_000,
  });

export const useCategoriasFinancieras = () =>
  useQuery({
    queryKey: finanzasKeys.categorias(),
    queryFn: () => api.finanzas.categorias.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

export const useCrearMovimiento = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.finanzas.movimientos.crear(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: finanzasKeys.all }),
  });
};

export const useCrearCategoria = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.finanzas.categorias.crear(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: finanzasKeys.categorias() }),
  });
};

export const useActualizarCategoria = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => api.finanzas.categorias.actualizar(id, payload).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: finanzasKeys.categorias() }),
  });
};

export const useEliminarCategoria = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.finanzas.categorias.eliminar(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: finanzasKeys.categorias() }),
  });
};

