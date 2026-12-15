import http from '../http/client';

/**
 * @module finanzasService
 * @description Servicio del módulo Finanzas — American Gianna Admin
 *
 * Recursos cubiertos:
 *   - Movimientos Financieros  (GET/POST  /finanzas/movimientos)
 *   - Balance                  (GET       /finanzas/balance)
 *   - Categorías Financieras   (GET/POST/PUT/DELETE  /categorias-financieras)
 *   - Cajas                    (GET/POST             /cajas/*)
 *
 * Permisos requeridos:
 *   - movimientos / balance / categorías → Finanzas,puede_ver | puede_crear | puede_editar | puede_eliminar
 *   - cajas (historial)                  → Configuracion,puede_ver
 *   - cajas (activa/abrir/cerrar)        → Ventas,puede_ver | puede_crear | puede_editar
 */
const finanzasService = {

  // ─── Movimientos Financieros ────────────────────────────────────────────────
  movimientos: {
    /**
     * Lista todos los movimientos financieros (ingresos y egresos).
     * @param {Object} [params] - Filtros opcionales:
     *   - tipo            ('ingreso' | 'egreso')
     *   - categoria_id    (number)
     *   - fecha_inicio    (string ISO)
     *   - fecha_fin       (string ISO)
     *   - page            (number)
     *   - per_page        (number)
     */
    listar: (params) =>
      http.get('/finanzas/movimientos', { params }),

    /**
     * Registra un nuevo movimiento financiero manual.
     * @param {Object} data - {
     *   tipo: 'ingreso' | 'egreso',
     *   categoria_id: number,
     *   monto: number,
     *   descripcion: string,
     *   fecha: string (ISO),
     *   metodo_pago_id?: number
     * }
     */
    crear: (data) =>
      http.post('/finanzas/movimientos', data),
  },

  // ─── Balance ────────────────────────────────────────────────────────────────
  /**
   * Obtiene el balance financiero del período indicado.
   * Incluye total de ingresos, egresos y saldo neto.
   * @param {Object} [params] - { fecha_inicio, fecha_fin, periodo }
   */
  getBalance: (params) =>
    http.get('/finanzas/balance', { params }),

  // ─── Categorías Financieras ─────────────────────────────────────────────────
  categorias: {
    /**
     * Lista todas las categorías financieras (ingresos/egresos).
     * @param {Object} [params] - { tipo: 'ingreso' | 'egreso', page }
     */
    listar: (params) =>
      http.get('/categorias-financieras', { params }),

    /**
     * Obtiene el detalle de una categoría financiera.
     * @param {number} id - ID de la categoría
     */
    obtener: (id) =>
      http.get(`/categorias-financieras/${id}`),

    /**
     * Crea una nueva categoría financiera.
     * @param {Object} data - { nombre, tipo: 'ingreso' | 'egreso', descripcion }
     */
    crear: (data) =>
      http.post('/categorias-financieras', data),

    /**
     * Actualiza una categoría financiera existente.
     * @param {number} id   - ID de la categoría
     * @param {Object} data - Campos a actualizar
     */
    actualizar: (id, data) =>
      http.put(`/categorias-financieras/${id}`, data),

    /**
     * Elimina una categoría financiera.
     * @param {number} id - ID de la categoría
     */
    eliminar: (id) =>
      http.delete(`/categorias-financieras/${id}`),
  },

  // ─── Cajas (Apertura / Cierre) ──────────────────────────────────────────────
  cajas: {
    /**
     * Lista el historial de sesiones de caja.
     * @param {Object} [params] - { fecha_inicio, fecha_fin, page }
     * @param {Object} [config] - Axios config opcional (ej: { signal })
     */
    listar: (params, config = {}) =>
      http.get('/cajas', { params, ...config }),

    /**
     * Obtiene la sesión de caja actualmente activa.
     * Retorna null si no hay ninguna caja abierta.
     */
    getActiva: (config = {}) =>
      http.get('/cajas/activa', config),

    /**
     * Abre una nueva sesión de caja.
     * @param {Object} data - { monto_inicial: number, notas?: string }
     */
    abrir: (data) =>
      http.post('/cajas/abrir', data),

    /**
     * Cierra la sesión de caja activa.
     * @param {Object} data - { monto_cierre: number, observaciones?: string }
     */
    cerrar: (data) =>
      http.post('/cajas/cerrar', data),

    /**
     * Registra un ingreso o retiro manual de efectivo en la caja activa.
     * @param {Object} data - { tipo: 'entrada'|'salida', monto: number, concepto: string, numero_comprobante?: string }
     */
    registrarMovimiento: (data) =>
      http.post('/cajas/movimientos', data),

    /**
     * Obtiene el resumen/ticket consolidado de un turno de caja.
     * @param {number} id - ID de la caja
     */
    obtenerResumen: (id) =>
      http.get(`/cajas/${id}/resumen`),
  },
};

export default finanzasService;
