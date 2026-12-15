import { QueryClient } from '@tanstack/react-query';

/**
 * Instancia global del QueryClient para TanStack Query.
 *
 * Configuración:
 * - staleTime: 30s → los datos se consideran "frescos" durante 30 segundos
 *   antes de refetchear en segundo plano al re-montar o re-enfocar la ventana.
 * - gcTime: 5min → los datos inactivos se mantienen en caché por 5 minutos
 *   antes de ser eliminados (evita re-fetching al navegar entre módulos).
 * - retry: 1 → solo 1 reintento en errores de red (evita spam al backend).
 * - refetchOnWindowFocus: true → refetch discreto al volver a la pestaña.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,        // 30 segundos
      gcTime: 5 * 60 * 1000,       // 5 minutos
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
});
