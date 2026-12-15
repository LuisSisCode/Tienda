import http from '../http/client';

/**
 * @module notificacionesService
 * @description Servicio de Notificaciones — American Gianna Admin
 *
 * Endpoints:
 *   GET    /admin/notificaciones                      → Listar notificaciones
 *   POST   /admin/notificaciones                      → Crear una nueva notificación
 *   PUT    /admin/notificaciones/{id}/leida           → Marcar como leída
 *   PUT    /admin/notificaciones/marcar-todas-leidas  → Marcar todas como leídas
 *   DELETE /admin/notificaciones/{id}                 → Descartar/eliminar notificación
 */
const notificacionesService = {
  listar: (params = {}) =>
    http.get('/notificaciones', { params }),

  crear: (data) =>
    http.post('/notificaciones', data),

  marcarLeida: (id) =>
    http.put(`/notificaciones/${id}/leida`),

  marcarTodasLeidas: () =>
    http.put('/notificaciones/marcar-todas-leidas'),

  eliminar: (id) =>
    http.delete(`/notificaciones/${id}`),
};

export default notificacionesService;
