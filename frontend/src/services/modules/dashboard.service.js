import http from '../http/client';

/**
 * @module dashboardService
 * @description Servicio del módulo Dashboard — American Gianna Admin
 *
 * Endpoints (requieren permiso: Finanzas,puede_ver):
 *   GET  /reportes/dashboard        → KPIs y métricas ejecutivas del día
 *   GET  /reportes/resumen-general  → Resumen consolidado del negocio
 *   GET  /reportes/tendencias       → Tendencias históricas de ventas y alquileres
 *
 * Todos los endpoints aceptan un objeto `params` con filtros opcionales:
 *   - fecha_inicio  (string ISO)
 *   - fecha_fin     (string ISO)
 *   - periodo       ('hoy' | 'semana' | 'mes' | 'anio')
 */
const dashboardService = {
  /**
   * Obtiene los KPIs ejecutivos del dashboard principal.
   * Incluye: ventas del día, alquileres activos, ingresos, inventario crítico.
   * @param {Object} [params] - Filtros opcionales (fecha_inicio, fecha_fin, periodo)
   */
  getKpis: (params) =>
    http.get('/reportes/dashboard', { params }),

  /**
   * Retorna el resumen general consolidado del negocio.
   * Incluye totales de ventas, alquileres, clientes y productos.
   * @param {Object} [params] - Filtros opcionales
   */
  getResumenGeneral: (params) =>
    http.get('/reportes/resumen-general', { params }),

  /**
   * Obtiene tendencias históricas de ventas, alquileres e ingresos.
   * Útil para gráficas de series de tiempo en el dashboard.
   * @param {Object} [params] - Filtros opcionales (periodo, fecha_inicio, fecha_fin)
   */
  getTendencias: (params) =>
    http.get('/reportes/tendencias', { params }),
};

export default dashboardService;
