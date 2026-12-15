import http from '../http/client';

/**
 * @module clientesService
 * @description Servicio reutilizable para el módulo de Clientes — American Gianna Admin
 */
const clientesService = {
  /**
   * Lista clientes con filtros y paginación (soporta término de búsqueda).
   * @param {Object} [params] - { buscar, page, per_page }
   */
  listar: (params, config = {}) =>
    http.get('/clientes', { params, ...config }),

  /**
   * Obtiene el detalle de un cliente por su ID.
   * @param {number} id
   */
  obtener: (id) =>
    http.get(`/clientes/${id}`),

  /**
   * Registra un nuevo cliente.
   * @param {Object} data - { nombre, cedula_i, telefono, direccion }
   */
  crear: (data) =>
    http.post('/clientes', data),

  /**
   * Actualiza los datos de un cliente existente.
   * @param {number} id
   * @param {Object} data
   */
  actualizar: (id, data) =>
    http.put(`/clientes/${id}`, data),

  /**
   * Elimina un cliente por su ID.
   * @param {number} id
   */
  eliminar: (id) =>
    http.delete(`/clientes/${id}`),
};

export default clientesService;
