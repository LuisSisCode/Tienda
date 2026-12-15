import http from '../http/client';

/**
 * @module configuracionService
 * @description Servicio del módulo Configuración y Administración — American Gianna Admin
 *
 * Recursos cubiertos:
 *   - Configuración Global  (GET/PUT       /configuraciones/*)
 *   - Auditoría            (GET            /auditorias/*)
 *   - Módulos              (GET            /modulos)
 *   - Usuarios             (GET/POST/PUT/DELETE  /usuarios)
 *   - Roles y Permisos     (GET/POST/PUT/DELETE  /roles)
 *
 * Permisos requeridos:
 *   - configuraciones / auditorias / modulos → Configuracion,puede_ver | puede_editar
 *   - usuarios                               → Usuarios,puede_ver | puede_crear | puede_editar | puede_eliminar
 *   - roles                                  → RolesPermisos,puede_ver | puede_editar | puede_eliminar
 */
const configuracionService = {

  // ─── Configuración Global del Sistema ──────────────────────────────────────
  configuraciones: {
    /**
     * Lista todos los parámetros de configuración global de la boutique.
     */
    listar: () =>
      http.get('/configuraciones'),

    /**
     * Actualiza un parámetro de configuración por su clave.
     * @param {string} clave - Clave de la configuración (ej: 'nombre_tienda', 'igv')
     * @param {any} valor    - Nuevo valor a asignar
     */
    actualizar: (clave, valor) =>
      http.put(`/configuraciones/${clave}`, { valor }),
  },

  // ─── Módulos del Sistema ───────────────────────────────────────────────────
  modulos: {
    /**
     * Lista todos los módulos registrados en el sistema ERP.
     */
    listar: () =>
      http.get('/modulos'),
  },

  // ─── Auditoría ─────────────────────────────────────────────────────────────
  auditorias: {
    /**
     * Lista la bitácora de auditoría (logs de seguridad y cambios).
     * @param {Object} [params] - { usuario_id, evento, fecha_inicio, fecha_fin, page }
     */
    listar: (params) =>
      http.get('/auditorias', { params }),

    /**
     * Obtiene el detalle de un registro de auditoría.
     * @param {number} id - ID del registro de auditoría
     */
    obtener: (id) =>
      http.get(`/auditorias/${id}`),
  },

  // ─── Usuarios de la Plataforma ─────────────────────────────────────────────
  usuarios: {
    /**
     * Lista todos los usuarios de la plataforma (empleados y administradores).
     * @param {Object} [params] - { buscar, rol_id, estado, page }
     */
    listar: (params) =>
      http.get('/usuarios', { params }),

    /**
     * Obtiene la información detallada de un usuario.
     * @param {number} id - ID del usuario
     */
    obtener: (id) =>
      http.get(`/usuarios/${id}`),

    /**
     * Registra un nuevo usuario en la plataforma.
     * Envia código de verificación por correo y mitiga checkdnsrr.
     * @param {Object} data - { nombre, apellidos, correo, contrasena, cargo, roles: number[] }
     */
    crear: (data) =>
      http.post('/usuarios', data),

    /**
     * Actualiza la información de un usuario.
     * @param {number} id   - ID del usuario
     * @param {Object} data - Campos a actualizar (nombre, apellidos, cargo, estado, roles)
     */
    actualizar: (id, data) =>
      http.put(`/usuarios/${id}`, data),

    /**
     * Restablece la contraseña de un usuario a una contraseña temporal o definida.
     * @param {number} id - ID del usuario
     * @param {Object} [data] - { nueva_contrasena, exigir_cambio }
     */
    resetearContrasena: (id, data = {}) =>
      http.post(`/usuarios/${id}/reset-password`, data),

    /**
     * Desbloquea la cuenta de un usuario bloqueado por intentos fallidos.
     * @param {number} id
     */
    unlock: (id) =>
      http.post(`/usuarios/${id}/unlock`),

    /**
     * Activa y marca como verificado el correo de un usuario manualmente (exclusivo Administrador).
     * @param {number} id - ID del usuario
     */
    activarManualmente: (id) =>
      http.post(`/usuarios/${id}/activar-manual`),

    /**
     * Elimina (o desactiva permanentemente) un usuario.
     * @param {number} id - ID del usuario
     */
    eliminar: (id) =>
      http.delete(`/usuarios/${id}`),
  },

  // ─── Roles y Permisos ──────────────────────────────────────────────────────
  roles: {
    /**
     * Lista todos los roles existentes con sus respectivos contadores.
     */
    listar: () =>
      http.get('/roles'),

    /**
     * Obtiene la configuración detallada y permisos asignados a un rol.
     * @param {number} id - ID del rol
     */
    obtener: (id) =>
      http.get(`/roles/${id}`),

    /**
     * Registra un nuevo rol.
     * @param {Object} data - { nombre, descripcion }
     */
    crear: (data) =>
      http.post('/roles', data),

    /**
     * Actualiza la matriz de permisos de un rol específico.
     * @param {number} id       - ID del rol
     * @param {Object} permisos - Matriz asociativa { modulo_id: { puede_ver, puede_crear, etc. } }
     */
    actualizarPermisos: (id, permisos) =>
      http.put(`/roles/${id}/permisos`, { permisos }),

    /**
     * Elimina un rol.
     * @param {number} id - ID del rol
     */
    eliminar: (id) =>
      http.delete(`/roles/${id}`),
  },

  // ─── Respaldo y Restauración de BD ─────────────────────────────────────────
  respaldo: {
    /**
     * Genera y exporta la base de datos completa.
     */
    exportar: () =>
      http.get('/respaldo/exportar'),

    /**
     * Importa y restaura la base de datos a partir de un archivo JSON.
     */
    importar: (formData) =>
      http.post('/respaldo/importar', formData),

    /**
     * Descarga el archivo de respaldo generado temporalmente.
     */
    descargar: (filename) =>
      http.get(`/respaldo/descargar/${filename}`, { responseType: 'blob' }),
  },

  // ─── Visual Content: Hero del Inicio ──────────────────────────────────────
  hero: {
    listar: () =>
      http.get('/hero'),
    crear: (formData) =>
      http.post('/hero', formData),
    actualizar: (id, formData) =>
      http.post(`/hero/${id}`, formData),
    eliminar: (id) =>
      http.delete(`/hero/${id}`),
  },

  // ─── Visual Content: Colecciones Dinámicas ────────────────────────────────
  colecciones: {
    listar: () =>
      http.get('/colecciones'),
    crear: (formData) =>
      http.post('/colecciones', formData),
    actualizar: (id, formData) =>
      http.post(`/colecciones/${id}`, formData),
    reordenar: (ordenArray) =>
      http.patch('/colecciones/reordenar', { orden: ordenArray }),
    eliminar: (id) =>
      http.delete(`/colecciones/${id}`),
  },
  // ─── Hardware & Dispositivos POS ──────────────────────────────────────────
  hardware: {
    obtenerImpresoras: (refresh = false) =>
      http.get('/hardware/printers', { params: { refresh } }),
    obtenerConfig: () =>
      http.get('/hardware/config'),
    guardarConfig: (data) =>
      http.post('/hardware/config', data),
    establecerPredeterminada: (printer_name) =>
      http.post('/hardware/set-default-printer', { printer_name }),
    limpiarCola: (printer_name) =>
      http.post('/hardware/clear-print-queue', { printer_name }),
    firmarQz: (toSign) =>
      http.post('/hardware/qz-sign', { request: toSign }, { responseType: 'text' }),
    obtenerCertificadoQz: () =>
      http.get('/hardware/qz-cert', { responseType: 'text' }),
  },
};

export default configuracionService;

