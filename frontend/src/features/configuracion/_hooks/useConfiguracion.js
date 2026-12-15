/**
 * Hooks de TanStack Query para el módulo Configuración.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../../services/http/api';

export const configuracionKeys = {
  all: ['configuracion'],
  tienda: () => ['configuracion', 'tienda'],
  roles: () => ['configuracion', 'roles'],
  usuarios: (params) => ['configuracion', 'usuarios', params],
};

export const useTienda = () =>
  useQuery({
    queryKey: configuracionKeys.tienda(),
    queryFn: () => api.configuracion.configuraciones.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

export const useRoles = () =>
  useQuery({
    queryKey: configuracionKeys.roles(),
    queryFn: () => api.configuracion.roles.listar().then((r) => r.data),
    staleTime: 5 * 60_000,
  });

export const useUsuarios = (params = {}) =>
  useQuery({
    queryKey: configuracionKeys.usuarios(params),
    queryFn: () => api.configuracion.usuarios.listar(params).then((r) => r.data),
  });

export const useActualizarTienda = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clave, valor }) => api.configuracion.configuraciones.actualizar(clave, valor).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: configuracionKeys.tienda() }),
  });
};
