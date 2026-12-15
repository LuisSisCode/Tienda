import http from '../http/client';

/**
 * @module inventarioService
 * @description Servicio del módulo Inventario — American Gianna Admin
 *
 * Recursos cubiertos:
 *   - Productos         (GET/POST/PUT/DELETE  /productos)
 *   - Variantes         (GET/POST/PUT/DELETE  /variantes)
 *   - Piezas Únicas     (GET/POST/PUT/DELETE  /piezas)
 *   - Inventarios       (GET/POST/PUT/DELETE  /inventarios)
 *   - Categorías        (GET/POST/PUT/DELETE  /categorias-inventario)
 *   - Compras           (GET/POST             /compras)
 *
 * Permisos requeridos: Inventario,puede_ver | puede_crear | puede_editar | puede_eliminar
 */

const catalogCache = new Map();
const inflightPromises = new Map();

function cachedGet(url, params = null, ttlMs = 5 * 60 * 1000) {
  const key = `${url}_${JSON.stringify(params || {})}`;
  const cached = catalogCache.get(key);
  if (cached && Date.now() - cached.timestamp < ttlMs) {
    return Promise.resolve(cached.response);
  }
  if (inflightPromises.has(key)) {
    return inflightPromises.get(key);
  }
  const promise = http.get(url, { params })
    .then((res) => {
      catalogCache.set(key, { response: res, timestamp: Date.now() });
      inflightPromises.delete(key);
      return res;
    })
    .catch((err) => {
      inflightPromises.delete(key);
      throw err;
    });
  inflightPromises.set(key, promise);
  return promise;
}

export function invalidateCatalogCache(prefix = '') {
  if (!prefix) {
    catalogCache.clear();
  } else {
    for (const key of catalogCache.keys()) {
      if (key.startsWith(prefix)) catalogCache.delete(key);
    }
  }
}

const inventarioService = {

  // ─── Productos ─────────────────────────────────────────────────────────────
  productos: {
    /**
     * Lista todos los productos con soporte de filtros y paginación.
     * @param {Object} [params] - { buscar, categoria_id, estado, page, per_page }
     */
    listar: (params, config = {}) =>
      http.get('/productos', { params, ...config }),

    /**
     * Obtiene el detalle de un producto junto con sus variantes.
     * @param {number} id - ID del producto
     */
    obtener: (id) =>
      http.get(`/productos/${id}`),

    /**
     * Crea un nuevo producto.
     * @param {Object|FormData} data - Datos del producto
     * @param {Object} [options] - Opciones adicionales de axios (ej. onUploadProgress)
     */
    crear: (data, options = {}) => {
      invalidateCatalogCache('/productos');
      if (data instanceof FormData) {
        return http.post('/productos', data, options);
      }
      return http.post('/productos', data, options);
    },

    /**
     * Actualiza un producto existente.
     * @param {number} id   - ID del producto
     * @param {Object|FormData} data - Campos a actualizar
     * @param {Object} [options] - Opciones adicionales de axios (ej. onUploadProgress)
     */
    actualizar: (id, data, options = {}) => {
      invalidateCatalogCache('/productos');
      if (data instanceof FormData) {
        if (!data.has('_method')) data.append('_method', 'PUT');
        return http.post(`/productos/${id}`, data, options);
      }
      return http.put(`/productos/${id}`, data, options);
    },

    /**
     * Busca un producto por coincidencia exacta de código de barras.
     * @param {string} codigo
     */
    buscarPorCodigo: (codigo) =>
      http.get(`/productos/buscar-por-codigo/${encodeURIComponent(codigo)}`),

    /**
     * Obtiene la URL o blob de la imagen del código de barras para imprimir.
     * @param {number} id
     */
    obtenerCodigoBarrasUrl: (id) =>
      `${http.defaults.baseURL}/productos/${id}/codigo-barras`,

    /**
     * Obtiene el blob de la imagen del código de barras con autenticación Axios.
     * Ideal para impresión directa en impresoras de etiquetas/tickets o apertura en pestaña.
     * @param {number} id
     */
    obtenerCodigoBarrasBlob: (id) =>
      http.get(`/productos/${id}/codigo-barras`, { responseType: 'blob' }),

    /**
     * Elimina un producto (soft-delete si aplica).
     * @param {number} id - ID del producto
     */
    eliminar: (id) => {
      invalidateCatalogCache('/productos');
      return http.delete(`/productos/${id}`);
    },
  },

  // ─── Variantes ─────────────────────────────────────────────────────────────
  variantes: {
    /**
     * Lista variantes con filtros opcionales.
     * @param {Object} [params] - { producto_id, talla, color, stock_min, page }
     */
    listar: (params) =>
      http.get('/variantes', { params }),

    /**
     * Obtiene el detalle de una variante.
     * @param {number} id - ID de la variante
     */
    obtener: (id) =>
      http.get(`/variantes/${id}`),

    /**
     * Obtiene los datos para imprimir la etiqueta de precio de la variante.
     * @param {number} id - ID de la variante
     */
    imprimirEtiqueta: (id) =>
      http.get(`/variantes/${id}/etiqueta`),

    /**
     * Crea una nueva variante de producto.
     * @param {Object} data - { producto_id, talla, color, precio, stock, codigo_barras }
     */
    crear: (data) =>
      http.post('/variantes', data),

    /**
     * Actualiza una variante existente.
     * @param {number} id   - ID de la variante
     * @param {Object} data - Campos a actualizar
     */
    actualizar: (id, data) =>
      http.put(`/variantes/${id}`, data),

    /**
     * Elimina una variante.
     * @param {number} id - ID de la variante
     */
    eliminar: (id) =>
      http.delete(`/variantes/${id}`),
  },

  // ─── Piezas Únicas ─────────────────────────────────────────────────────────
  piezasUnicas: {
    /**
     * Lista piezas únicas (artículos de alquiler individuales).
     * @param {Object} [params] - { estado, disponible, buscar, page }
     * @param {Object} [config] - Axios config como signal de AbortController
     */
    listar: (params, config = {}) =>
      http.get('/piezas', { params, ...config }),

    /**
     * Obtiene el detalle de una pieza única.
     * @param {number} id - ID de la pieza
     */
    obtener: (id) =>
      http.get(`/piezas/${id}`),

    /**
     * Obtiene los datos para imprimir la etiqueta de la pieza.
     * @param {number} id - ID de la pieza
     */
    imprimirEtiqueta: (id) =>
      http.get(`/piezas/${id}/etiqueta`),

    /**
     * Registra una nueva pieza única en el sistema.
     * @param {Object|FormData} data - { nombre, descripcion, precio_alquiler, estado, fotos[] }
     * @param {Object} [options]
     */
    crear: (data, options = {}) => {
      if (data instanceof FormData) {
        return http.post('/piezas', data, options);
      }
      return http.post('/piezas', data, options);
    },

    /**
     * Actualiza una pieza única existente.
     * @param {number} id   - ID de la pieza
     * @param {Object|FormData} data - Campos a actualizar
     * @param {Object} [options]
     */
    actualizar: (id, data, options = {}) => {
      if (data instanceof FormData) {
        if (!data.has('_method')) data.append('_method', 'PUT');
        return http.post(`/piezas/${id}`, data, options);
      }
      return http.put(`/piezas/${id}`, data, options);
    },

    /**
     * Elimina una pieza única del sistema.
     * @param {number} id - ID de la pieza
     */
    eliminar: (id) =>
      http.delete(`/piezas/${id}`),
  },

  // ─── Inventarios (movimientos de stock y familias) ─────────────────────────
  inventarios: {
    /**
     * Lista los movimientos/líneas de inventario.
     * @param {Object} [params] - { variante_id, tipo, fecha_inicio, fecha_fin, page }
     */
    listar: (params) =>
      cachedGet('/inventarios', params),

    /**
     * Obtiene el detalle de un movimiento de inventario.
     * @param {number} id - ID del movimiento
     */
    obtener: (id) =>
      http.get(`/inventarios/${id}`),

    /**
     * Registra un inventario o movimiento.
     * @param {Object|FormData} data - { nombre, descripcion, foto, ... }
     * @param {Object} [options]
     */
    crear: (data, options = {}) => {
      invalidateCatalogCache('/inventarios');
      if (data instanceof FormData) {
        return http.post('/inventarios', data, options);
      }
      return http.post('/inventarios', data, options);
    },

    /**
     * Corrige/actualiza un inventario existente.
     * Soporta JSON y FormData (adjunta _method=PUT para soporte de archivos en Laravel/PHP).
     * @param {number} id   - ID del inventario
     * @param {Object|FormData} data - Campos a actualizar
     * @param {Object} [options]
     */
    actualizar: (id, data, options = {}) => {
      invalidateCatalogCache('/inventarios');
      if (data instanceof FormData) {
        if (!data.has('_method')) data.append('_method', 'PUT');
        return http.post(`/inventarios/${id}`, data, options);
      }
      return http.put(`/inventarios/${id}`, data, options);
    },

    actualizarConForm: (id, formData, options = {}) => {
      invalidateCatalogCache('/inventarios');
      if (formData instanceof FormData && !formData.has('_method')) {
        formData.append('_method', 'PUT');
      }
      return http.post(`/inventarios/${id}`, formData, options);
    },

    /**
     * Elimina un movimiento o línea de inventario (solo con permiso de eliminar).
     * @param {number} id - ID del movimiento
     */
    eliminar: (id) => {
      const result = http.delete(`/inventarios/${id}`);
      result.finally(() => invalidateCatalogCache('/inventarios'));
      return result;
    },

    /**
     * Activa o desactiva la visibilidad pública de una línea de inventario.
     * @param {number} id - ID de la línea
     * @param {boolean} [activo] - Estado deseado (opcional)
     */
    activar: (id, activo) => {
      const result = http.patch(`/inventarios/${id}/activar`, activo !== undefined ? { activo } : {});
      result.finally(() => invalidateCatalogCache('/inventarios'));
      return result;
    },
  },

  // ─── Categorías de Inventario ───────────────────────────────────────────────
  categorias: {
    /**
     * Lista todas las categorías de inventario.
     * @param {Object} [params] - { buscar, page }
     */
    listar: (params) =>
      cachedGet('/categorias-inventario', { per_page: 500, ...(params || {}) }),

    /**
     * Obtiene el detalle de una categoría.
     * @param {number} id - ID de la categoría
     */
    obtener: (id) =>
      http.get(`/categorias-inventario/${id}`),

    /**
     * Crea una nueva categoría de inventario.
     * @param {Object} data - { nombre, descripcion }
     */
    crear: (data) => {
      invalidateCatalogCache('/categorias-inventario');
      return http.post('/categorias-inventario', data);
    },

    /**
     * Actualiza una categoría existente.
     * @param {number} id   - ID de la categoría
     * @param {Object} data - Campos a actualizar
     */
    actualizar: (id, data) => {
      invalidateCatalogCache('/categorias-inventario');
      return http.put(`/categorias-inventario/${id}`, data);
    },

    /**
     * Elimina una categoría.
     * @param {number} id - ID de la categoría
     */
    eliminar: (id) => {
      invalidateCatalogCache('/categorias-inventario');
      return http.delete(`/categorias-inventario/${id}`);
    },

    /**
     * Activa o desactiva la visibilidad pública de una subcategoría de inventario.
     * @param {number} id - ID de la categoría
     * @param {boolean} [activo] - Estado deseado (opcional)
     */
    activar: (id, activo) => {
      invalidateCatalogCache('/categorias-inventario');
      return http.patch(`/categorias-inventario/${id}/activar`, activo !== undefined ? { activo } : {});
    },
  },

  // ─── Compras ────────────────────────────────────────────────────────────────
  compras: {
    /**
     * Consulta el saldo acumulado disponible proveniente de cajas cerradas.
     */
    saldoCajasCerradas: () =>
      http.get('/compras/saldo-cajas-cerradas'),

    /**
     * Lista el registro de compras a proveedores.
     * @param {Object} [params] - { fecha_inicio, fecha_fin, proveedor, page }
     */
    listar: (params) =>
      http.get('/compras', { params }),

    /**
     * Obtiene el detalle de una compra.
     * @param {number} id - ID de la compra
     */
    obtener: (id) =>
      http.get(`/compras/${id}`),

    /**
     * Registra una nueva compra a proveedor.
     * @param {Object} data - { proveedor, items[], total, fecha }
     */
    crear: (data) =>
      http.post('/compras', data),

    /**
     * Actualiza una compra existente (solo admin).
     * @param {number} id - ID de la compra
     * @param {Object} data
     */
    actualizar: (id, data) =>
      http.put(`/compras/${id}`, data),

    /**
     * Anula/revierte una compra existente (solo admin).
     * @param {number} id - ID de la compra
     * @param {string} motivo
     */
    anular: (id, motivo) =>
      http.delete(`/compras/${id}`, { data: { motivo } }),
  },

  // ─── Marcas ─────────────────────────────────────────────────────────────────
  marcas: {
    listar: (params) =>
      cachedGet('/marcas', params),
    crear: (data) => {
      invalidateCatalogCache('/marcas');
      return http.post('/marcas', data);
    },
  },

  // ─── Tallas y Colores Catalogs ──────────────────────────────────────────────
  tallas: {
    listar: (params) =>
      cachedGet('/tallas', params),
    crear: (data) => {
      invalidateCatalogCache('/tallas');
      return http.post('/tallas', data);
    },
  },
  colores: {
    listar: (params) =>
      cachedGet('/colores', params),
    crear: (data) => {
      invalidateCatalogCache('/colores');
      return http.post('/colores', data);
    },
  },
};

export default inventarioService;
