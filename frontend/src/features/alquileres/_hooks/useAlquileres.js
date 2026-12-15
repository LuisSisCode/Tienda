/**
 * Hooks de TanStack Query para el módulo Alquileres.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../../services/http/api';

export const alquileresKeys = {
  all: ['alquileres'],
  lista: (params) => ['alquileres', 'lista', params],
  detalle: (id) => ['alquileres', 'detalle', id],
};

export const useAlquileres = (params = {}) =>
  useQuery({
    queryKey: alquileresKeys.lista(params),
    queryFn: () => api.alquileres.listar(params).then((r) => r.data),
  });

export const useAlquiler = (id) =>
  useQuery({
    queryKey: alquileresKeys.detalle(id),
    queryFn: () => api.alquileres.obtener(id).then((r) => r.data),
    enabled: !!id,
  });

export const useCrearAlquiler = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.alquileres.crear(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: alquileresKeys.all }),
  });
};

export const useRegistrarDevolucion = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => api.alquileres.registrarDevolucion(id, data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: alquileresKeys.all }),
  });
};
