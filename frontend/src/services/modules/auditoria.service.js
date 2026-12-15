import http from '../http/client';

/**
 * @module auditoriaService
 * @description Servicio de Auditoría de Negocio — American Gianna Admin
 *
 * Endpoints:
 *   GET /admin/auditorias      → Listar bitácora con filtros, ordenamiento y paginación
 *   GET /admin/auditorias/{id} → Detalle específico de un registro de auditoría
 */
const auditoriaService = {
  /**
   * Lista registros de auditoría con filtros.
   * @param {Object} params - { buscar, tabla_afectada, accion, id_usuario, fecha_desde, fecha_hasta, page, per_page }
   */
  listar: (params = {}) =>
    http.get('/auditorias', { params }),

  /**
   * Obtiene el detalle de un registro específico de auditoría.
   * @param {number|string} id
   */
  obtenerDetalle: (id) =>
    http.get(`/auditorias/${id}`),

  /**
   * Lista registros de auditoría de seguridad con filtros.
   * @param {Object} params - { buscar, evento, fecha_desde, fecha_hasta, page, per_page }
   */
  listarSeguridad: (params = {}) =>
    http.get('/auditorias-seguridad', { params }),
};

export default auditoriaService;
