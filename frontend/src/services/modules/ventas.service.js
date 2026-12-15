import http from '../http/client';

/**
 * @module ventasService
 * @description Servicio del módulo Ventas — American Gianna Admin
 *
 * Recursos cubiertos:
 *   - Ventas       (GET/POST/revert  /ventas)
 *   - Clientes     (GET/POST/PUT/DELETE  /clientes)
 *   - Métodos Pago (GET/POST/PUT/DELETE  /metodos-pago)
 *
 * Permisos requeridos: Ventas,puede_ver | puede_crear | puede_editar | puede_eliminar | puede_revertir
 */
const metodosPagoCache = new Map();
const metodosInflight = new Map();

function cachedMetodosGet(url, params = null, ttlMs = 5 * 60 * 1000) {
  const key = `${url}_${JSON.stringify(params || {})}`;
  const cached = metodosPagoCache.get(key);
  if (cached && Date.now() - cached.timestamp < ttlMs) {
    return Promise.resolve(cached.response);
  }
  if (metodosInflight.has(key)) {
    return metodosInflight.get(key);
  }
  const promise = http.get(url, { params })
    .then((res) => {
      metodosPagoCache.set(key, { response: res, timestamp: Date.now() });
      metodosInflight.delete(key);
      return res;
    })
    .catch((err) => {
      metodosInflight.delete(key);
      throw err;
    });
  metodosInflight.set(key, promise);
  return promise;
}

const ventasService = {

  // ─── Ventas ─────────────────────────────────────────────────────────────────
  ventas: {
    /**
     * Lista todas las ventas con paginación y filtros.
     * @param {Object} [params] - { fecha_inicio, fecha_fin, cliente_id, estado, metodo_pago_id, page, per_page }
     */
    listar: (params) =>
      http.get('/ventas', { params }),

    /**
     * Obtiene el detalle completo de una venta con sus ítems.
     * @param {number} id - ID de la venta
     */
    obtener: (id) =>
      http.get(`/ventas/${id}`),

    /**
     * Obtiene los datos de la boleta/comprobante de una venta para impresión.
     * @param {number} id - ID de la venta
     */
    imprimirBoleta: (id) =>
      http.get(`/ventas/${id}/boleta`),

    /**
     * Obtiene la boleta de venta como blob para renderizar en iframe sin exponer el token en la URL.
     * El cliente HTTP envía el token en la cabecera Authorization: Bearer, no en la query string.
     * @param {number} id - ID de la venta
     * @returns {Promise<string>} URL de objeto local (blob:) que debe liberarse con URL.revokeObjectURL()
     */
    obtenerBoletaBlob: (id) =>
      http.get(`/ventas/${id}/boleta`, { responseType: 'blob' })
        .then((res) => URL.createObjectURL(res.data)),

    /**
     * Registra una nueva venta con sus ítems.
     * @param {Object} data - { cliente_id, metodo_pago_id, items[], descuento, notas }
     */
    crear: (data) =>
      http.post('/ventas', data),

    /**
     * Revierte (anula) una venta — requiere permiso puede_revertir.
     * Devuelve el stock y genera el registro de reversión.
     * @param {number} id     - ID de la venta
     * @param {string} motivo - Motivo obligatorio de la reversión
     */
    revertir: (id, motivo) =>
      http.post(`/ventas/${id}/revert`, { motivo }),

    /**
     * Elimina / revierte una venta mediante RESTful DELETE.
     * @param {number} id     - ID de la venta
     * @param {string} motivo - Motivo obligatorio de la anulación
     */
    eliminar: (id, motivo) =>
      http.delete(`/ventas/${id}`, { data: { motivo } }),

    /**
     * Registra una devolución (reembolso) total o parcial para una venta.
     * @param {number} id - ID de la venta
     * @param {Object} data - { motivo, detalles: [{ id_detalle_v, cantidad }] }
     */
    devolucion: (id, data) =>
      http.post(`/ventas/${id}/devolucion`, data),
  },

  // ─── Clientes ────────────────────────────────────────────────────────────────
  clientes: {
    /**
     * Lista todos los clientes con búsqueda y paginación.
     * @param {Object} [params] - { buscar, page, per_page }
     */
    listar: (params) =>
      http.get('/clientes', { params }),

    /**
     * Obtiene el detalle de un cliente incluyendo su historial de compras.
     * @param {number} id - ID del cliente
     */
    obtener: (id) =>
      http.get(`/clientes/${id}`),

    /**
     * Registra un nuevo cliente.
     * @param {Object} data - { nombre, apellidos, dni, telefono, correo, direccion }
     */
    crear: (data) =>
      http.post('/clientes', data),

    /**
     * Actualiza los datos de un cliente.
     * @param {number} id   - ID del cliente
     * @param {Object} data - Campos a actualizar
     */
    actualizar: (id, data) =>
      http.put(`/clientes/${id}`, data),

    /**
     * Elimina un cliente del sistema.
     * @param {number} id - ID del cliente
     */
    eliminar: (id) =>
      http.delete(`/clientes/${id}`),
  },

  // ─── Métodos de Pago ─────────────────────────────────────────────────────────
  metodosPago: {
    /**
     * Lista todos los métodos de pago disponibles.
     * @param {Object} [params] - { activo, page }
     */
    listar: (params) =>
      cachedMetodosGet('/metodos-pago', params),

    /**
     * Obtiene el detalle de un método de pago.
     * @param {number} id - ID del método de pago
     */
    obtener: (id) =>
      http.get(`/metodos-pago/${id}`),

    /**
     * Crea un nuevo método de pago.
     * @param {Object} data - { nombre, descripcion, activo }
     */
    crear: (data) => {
      metodosPagoCache.clear();
      return http.post('/metodos-pago', data);
    },

    /**
     * Actualiza un método de pago existente.
     * @param {number} id   - ID del método de pago
     * @param {Object} data - Campos a actualizar
     */
    actualizar: (id, data) => {
      metodosPagoCache.clear();
      return http.put(`/metodos-pago/${id}`, data);
    },

    /**
     * Elimina un método de pago.
     * @param {number} id - ID del método de pago
     */
    eliminar: (id) => {
      metodosPagoCache.clear();
      return http.delete(`/metodos-pago/${id}`);
    },
  },

  // ─── Caja (Gestión del Turno) ──────────────────────────────────────────────
  caja: {
    obtenerEstado: (config = {}) => http.get('/cajas/activa', config),
    abrir: (data, config = {}) => http.post('/cajas/abrir', data, config),
    cerrar: (data, config = {}) => http.post('/cajas/cerrar', data, config),
    registrarMovimiento: (data, config = {}) => http.post('/cajas/movimientos', data, config),
    obtenerResumen: (id, config = {}) => http.get(`/cajas/${id}/resumen`, config),
  },
};

export default ventasService;
