import http from '../http/client';

/**
 * @module alquileresService
 * @description Servicio del módulo Alquileres — American Gianna Admin
 */
const alquileresService = {
  /**
   * Lista todos los alquileres con filtros y paginación.
   * @param {Object} [params] - { estado, id_cliente, buscar, sort_by, sort_dir, page, per_page }
   */
  listar: (params, config = {}) =>
    http.get('/alquileres', { params, ...config }),

  /**
   * Obtiene el detalle completo de un alquiler.
   * @param {number} id - ID del alquiler
   */
  obtener: (id) =>
    http.get(`/alquileres/${id}`),

  /**
   * Registra un nuevo contrato de alquiler.
   * @param {Object} data - { id_cliente, id_metodo_p, fecha_devolucion_estimada, garantia, detalles, monto_recibido, cambio }
   */
  crear: (data) =>
    http.post('/alquileres', data),

  /**
   * Registra la devolución de las piezas de un alquiler activo.
   * @param {number} id - ID del alquiler
   * @param {Object} data - { me_multa_retraso, me_multa_danio, devuelve_garantia, detalles: [{ id_pieza, condicion_devolucion }] }
   */
  registrarDevolucion: (id, data) =>
    http.post(`/alquileres/${id}/devolucion`, data),

  /**
   * Obtiene la vista/boleta de impresión del alquiler.
   * @param {number} id - ID del alquiler
   */
  imprimirBoleta: (id) =>
    http.get(`/alquileres/${id}/boleta`),

  /**
   * Genera la URL absoluta limpia para abrir la boleta en pestaña sin duplicar /admin
   * @param {number} id - ID del alquiler
   */
  obtenerBoletaUrl: (id) => {
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/admin';
    const cleanBase = apiBase.replace(/\/+$/, '');
    return `${cleanBase}/alquileres/${id}/boleta`;
  },
  /**
   * Marca un alquiler como devuelto (libera inventario, actualiza estado). Alias de registrarDevolucion.
   * @param {number} id - ID del alquiler
   * @param {Object} [data] - { multa_retraso, multa_danio, devuelve_garantia, detalles }
   */
  devolver: (id, data = {}) =>
    http.post(`/alquileres/${id}/devolucion`, data),

  /**
   * Aplica una multa por retraso o daño.
   * @param {number} id - ID del alquiler
   * @param {Object} data - { tipo: 'retraso' | 'danio', monto, motivo }
   */
  aplicarMulta: (id, data) =>
    http.post(`/alquileres/${id}/multa`, data),
};

export default alquileresService;
