import http from '../http/client';

/**
 * @module reportesService
 * @description Servicio del módulo Reportes — American Gianna Admin
 *
 * Todos los endpoints requieren permiso: Finanzas,puede_ver
 * Todos aceptan un objeto `params` con filtros de fecha y periodo.
 *
 * Parámetros comunes disponibles en todos los reportes:
 *   @param {string} [params.fecha_inicio] - Fecha de inicio ISO (ej: '2025-01-01')
 *   @param {string} [params.fecha_fin]    - Fecha de fin ISO    (ej: '2025-12-31')
 *   @param {string} [params.periodo]      - Atajo: 'hoy' | 'semana' | 'mes' | 'trimestre' | 'anio'
 *   @param {string} [params.formato]      - 'json' | 'pdf' | 'excel' (si aplica)
 */
const reportesService = {

  // ─── Dashboard Ejecutivo ────────────────────────────────────────────────────
  /**
   * KPIs del dashboard ejecutivo: ventas del día, alquileres activos,
   * ingresos totales, stock crítico y comparativa con período anterior.
   */
  getDashboard: (params) =>
    http.get('/reportes/dashboard', { params }),

  /**
   * Resumen general consolidado del negocio.
   * Totales acumulados de ventas, alquileres, clientes y productos.
   */
  getResumenGeneral: (params) =>
    http.get('/reportes/resumen-general', { params }),

  // ─── Reportes de Ventas ─────────────────────────────────────────────────────
  /**
   * Reporte detallado de ventas: listado, totales, ticket promedio
   * y desglose por método de pago.
   */
  getVentas: (params) =>
    http.get('/reportes/ventas', { params }),

  /**
   * Desempeño de ventas en el tiempo (series temporales).
   * Útil para gráficas de tendencia de ingresos.
   */
  getDesempenoVentas: (params) =>
    http.get('/reportes/desempeno-ventas', { params }),

  /**
   * Análisis de ventas agrupado por categoría de producto.
   */
  getCategorias: (params) =>
    http.get('/reportes/categorias', { params }),

  /**
   * Ranking de productos más vendidos / con mayor ingreso.
   */
  getProductos: (params) =>
    http.get('/reportes/productos', { params }),

  /**
   * Análisis del comportamiento y valor de los clientes (frecuencia, LTV).
   */
  getClientes: (params) =>
    http.get('/reportes/clientes', { params }),

  // ─── Reportes de Inventario ─────────────────────────────────────────────────
  /**
   * Estado actual del inventario: stock por producto/variante,
   * productos con stock bajo y valorización total.
   */
  getInventario: (params) =>
    http.get('/reportes/inventario', { params }),

  // ─── Reportes de Alquileres ─────────────────────────────────────────────────
  /**
   * Reporte de alquileres: activos, devueltos, vencidos e ingresos por alquiler.
   */
  getAlquileres: (params) =>
    http.get('/reportes/alquileres', { params }),

  // ─── Reportes Financieros ───────────────────────────────────────────────────
  /**
   * Reporte financiero completo: ingresos, egresos, balance y flujo de caja.
   */
  getFinanciero: (params) =>
    http.get('/reportes/financiero', { params }),

  /**
   * Resumen financiero simplificado (compatible con dashboard financiero).
   */
  getResumenFinanciero: (params) =>
    http.get('/reportes/resumen-financiero', { params }),

  /**
   * Libro de caja detallado: movimiento a movimiento cronológico.
   */
  getLibroCaja: (params) =>
    http.get('/reportes/libro-caja', { params }),

  /**
   * Reporte de apertura/cierre de cajas: saldos iniciales, finales y diferencias.
   */
  getReporteCaja: (params) =>
    http.get('/reportes/caja', { params }),

  /**
   * Análisis de rentabilidad: margen por producto, categoría y período.
   */
  getRentabilidad: (params) =>
    http.get('/reportes/rentabilidad', { params }),

  // ─── Reportes de Tendencias ────────────────────────────────────────────────
  /**
   * Tendencias históricas de las métricas clave del negocio.
   */
  getTendencias: (params) =>
    http.get('/reportes/tendencias', { params }),

  // ─── Reportes de Administración ─────────────────────────────────────────────
  /**
   * Actividad de usuarios: accesos, operaciones por usuario y auditoría.
   */
  getUsuarios: (params) =>
    http.get('/reportes/usuarios', { params }),

  /**
   * Reporte de auditoría del sistema: eventos de seguridad y cambios críticos.
   */
  getAuditoria: (params) =>
    http.get('/reportes/auditoria', { params }),

  // ─── Reportes v2 — Controladores por módulo ─────────────────────────────────
  // Estos métodos apuntan a la nueva API (/v2/) que devuelve el JSON exacto
  // que cada Tab necesita. Los métodos legacy de arriba se mantienen intactos.

  /**
   * ⓪ Reporte completo de Resumen / Dashboard Ejecutivo (v2).
   */
  getResumenV2: (params) =>
    http.get('/reportes/v2/resumen', { params }),

  /**
   * ① Reporte completo de Ventas (v2).
   * Devuelve: periodo, kpis (con variacion_pct), donuts, curva_temporal,
   *           ranking_vendedores, tabla (paginada).
   *
   * @param {Object} params
   * @param {string} [params.periodo]        hoy|esta_semana|este_mes|este_anio|todo|personalizado
   * @param {string} [params.fecha_desde]    Y-m-d (solo si periodo=personalizado)
   * @param {string} [params.fecha_hasta]    Y-m-d (solo si periodo=personalizado)
   * @param {number} [params.id_usuario]     Filtrar por vendedor
   * @param {number} [params.id_metodo_pago] Filtrar por método de pago
   * @param {string} [params.buscar]         Buscar por número de boleta
   * @param {number} [params.page]           Página de la tabla (default 1)
   * @param {number} [params.per_page]       Registros por página (default 15)
   */
  getVentasV2: (params) =>
    http.get('/reportes/v2/ventas', { params }),

  /**
   * ② Reporte completo de Alquileres (v2).
   * Devuelve: periodo, kpis, donuts, curva_temporal, bloque_atrasados,
   *           proximas_devoluciones, tabla (paginada).
   *
   * @param {Object} params
   */
  getAlquileresV2: (params) =>
    http.get('/reportes/v2/alquileres', { params }),

  /**
   * ③ Reporte completo Financiero / P&L / Libro Caja (v2).
   * Devuelve: periodo, kpis, donuts, resumen_lateral, evolucion_mensual, tabla (paginada).
   *
   * @param {Object} params
   */
  getFinancieroV2: (params) =>
    http.get('/reportes/v2/financiero', { params }),

  /**
   * ④ Reporte completo de Productos / Catálogo (v2).
   * Devuelve: periodo, kpis, donuts, top_productos, alertas_stock, tabla (paginada).
   *
   * @param {Object} params
   */
  getProductosV2: (params) =>
    http.get('/reportes/v2/productos', { params }),
};

export default reportesService;
