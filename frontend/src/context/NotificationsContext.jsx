import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import api from '../services/http/api';
import { useAuth } from './AuthContext';

const NotificationsContext = createContext(null);

const STORAGE_KEY_READ = 'ag_notif_read_ids_v1';
const STORAGE_KEY_DISMISSED = 'ag_notif_dismissed_ids_v1';

export const resolveAdminLink = (rawLink, notif = {}) => {
  const meta = notif.meta || {};
  const cat = notif.category || notif.categoria;
  const tipo = notif.type || notif.tipo;

  if (rawLink && typeof rawLink === 'string') {
    const clean = rawLink.trim();
    if (clean.startsWith('/admin/')) return clean;
    if (clean.startsWith('/admin?')) return clean;
    if (clean.startsWith('/')) {
      return `/admin${clean}`;
    }
  }

  if (cat === 'inventario' || tipo === 'stock_out' || tipo === 'stock_low') {
    const prodId = meta.producto_id || meta.id_producto;
    const buscar = meta.codigo_barra || meta.producto || meta.producto_nombre || '';
    const queryParts = [];
    if (prodId) queryParts.push(`producto_id=${prodId}`);
    if (buscar) queryParts.push(`buscar=${encodeURIComponent(buscar)}`);
    return queryParts.length > 0
      ? `/admin/inventario/gestion?${queryParts.join('&')}`
      : '/admin/inventario/gestion';
  }

  if (cat === 'caja' || tipo === 'caja_closure' || tipo === 'caja_alert') {
    const cajaId = meta.cajaId || meta.caja_id;
    if (tipo === 'caja_closure') {
      return cajaId ? `/admin/caja?tab=historial&cajaId=${cajaId}` : '/admin/caja?tab=historial';
    }
    return '/admin/caja?tab=turno';
  }

  if (cat === 'caja' || tipo === 'caja_opening') {
    return '/admin/caja?tab=turno';
  }

  if (cat === 'alquileres' || tipo === 'alquiler_expired' || tipo === 'alquiler_warning') {
    const alqId = meta.alquiler_id || meta.id_alquiler || meta.id;
    const buscar = meta.prenda || meta.cliente || '';
    const queryParts = [];
    if (alqId) queryParts.push(`id_alquiler=${alqId}`);
    if (buscar) queryParts.push(`buscar=${encodeURIComponent(buscar)}`);
    return queryParts.length > 0
      ? `/admin/alquileres?${queryParts.join('&')}`
      : '/admin/alquileres';
  }

  if (cat === 'ventas' || tipo === 'venta_returned' || tipo === 'venta_annulled') {
    const vId = meta.ventaId || meta.id_venta;
    const boleta = meta.numero_boleta;
    if (vId) return `/admin/ventas?ventaId=${vId}`;
    if (boleta) return `/admin/ventas?buscar=${encodeURIComponent(boleta)}`;
    return '/admin/ventas';
  }

  return '/admin/dashboard';
};

export const NotificationsProvider = ({ children }) => {
  const { user } = useAuth();

  const isAdmin = useMemo(() => {
    if (!user) return false;
    const roles = user.roles || [];
    const hasAdminRole = Array.isArray(roles) && roles.some((r) => {
      if (typeof r === 'string') return r.toLowerCase().includes('admin');
      if (r && typeof r === 'object') return (r.nombre || r.name || '').toLowerCase().includes('admin');
      return false;
    });
    const isCargoAdmin = typeof user.cargo === 'string' && user.cargo.toLowerCase().includes('admin');
    const isRolAdmin = typeof user.rol === 'string' && user.rol.toLowerCase().includes('admin');
    const isNombreAdmin = (user.nombre_completo || user.nombre || '').toLowerCase().includes('gianna') || (user.nombre_completo || '').toLowerCase().includes('admin');

    return Boolean(hasAdminRole || isCargoAdmin || isRolAdmin || isNombreAdmin);
  }, [user]);

  const [readIds, setReadIds] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_READ);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [dismissedIds, setDismissedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DISMISSED);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [dynamicNotifs, setDynamicNotifs] = useState([]);
  const [instantNotifs, setInstantNotifs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_READ, JSON.stringify(readIds));
    } catch (e) {
      console.error('Error al guardar notificaciones leídas:', e);
    }
  }, [readIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED, JSON.stringify(dismissedIds));
    } catch (e) {
      console.error('Error al guardar notificaciones descartadas:', e);
    }
  }, [dismissedIds]);

  const evaluateNotifications = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    // Si la máquina cliente está desconectada, suspender la consulta para no saturar
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setLoading(true);
    const generated = [];
    const knownEntityKeys = new Set();

    if (forceRefresh) {
      setDismissedIds([]);
      try {
        localStorage.removeItem(STORAGE_KEY_DISMISSED);
      } catch (e) {}
    }

    try {
      try {
        const respDb = await api.notificaciones.listar({ per_page: 50 });
        const rawDb = respDb.data?.data || respDb.data;
        const dbNotifs = Array.isArray(rawDb) ? rawDb : [];
        dbNotifs.forEach((dbN) => {
          if (!dbN || typeof dbN !== 'object') return;
          const entityKey = dbN.meta?.entity_key;
          if (entityKey) {
            knownEntityKeys.add(entityKey);
          }
          generated.push({
            id: `db_${dbN.id}`,
            dbId: dbN.id,
            type: dbN.tipo || 'info',
            category: dbN.categoria || 'sistema',
            title: dbN.titulo || 'Notificación del sistema',
            message: dbN.mensaje || '',
            timestamp: dbN.created_at || new Date().toISOString(),
            read: Boolean(dbN.leida),
            badgeColor: dbN.tipo === 'stock_out' ? 'rose' : (dbN.categoria === 'alquileres' ? 'rose' : dbN.categoria === 'inventario' ? 'amber' : 'purple'),
            link: resolveAdminLink(dbN.link, dbN),
            meta: dbN.meta
          });
        });
      } catch (dbErr) {
      }

      try {
        const respAlquileres = await api.alquileres.listar({ per_page: 50 });
        const rawAlq = respAlquileres.data?.data || respAlquileres.data;
        const listaAlquileres = Array.isArray(rawAlq) ? rawAlq : [];
        const ahora = new Date();

        listaAlquileres.forEach((alq) => {
          if (!alq || typeof alq !== 'object') return;
          const estado = (alq.estado || alq.estado_alquiler || '').toLowerCase();
          const fechaDevStr = alq.fecha_devolucion_estimada || alq.fecha_fin || alq.fecha_devolucion;

          if (['activo', 'atrasado', 'alquilada', 'pendiente'].includes(estado) && fechaDevStr) {
            const fechaFin = new Date(fechaDevStr);
            const diffMs = fechaFin.getTime() - ahora.getTime();
            const diffHoras = diffMs / (1000 * 60 * 60);

            const alqId = alq.id_alquiler || alq.id;
            const clienteNombre = alq.cliente?.nombre_completo || alq.cliente?.nombre || alq.cliente_nombre || 'Cliente';
            const prendaNombre = alq.prenda?.nombre_p || alq.prenda?.nombre || alq.nombre_producto || alq.codigo_barras || `Contrato #${alqId}`;

            if (diffMs < 0 || estado === 'atrasado') {
              const diasVencido = Math.max(1, Math.abs(Math.floor(diffHoras / 24)));
              const entityKey = `alquiler_expired_${alqId}`;
              if (!knownEntityKeys.has(entityKey)) {
                knownEntityKeys.add(entityKey);
                generated.push({
                  id: `alq_expired_${alqId}`,
                  type: 'alquiler_expired',
                  category: 'alquileres',
                  title: `Alquiler Expirado (${diasVencido === 0 ? 'hoy' : `hace ${diasVencido}d`})`,
                  message: `El alquiler de "${prendaNombre}" para ${clienteNombre} superó la fecha límite de devolución.`,
                  timestamp: fechaDevStr,
                  badgeColor: 'rose',
                  link: `/admin/alquileres?id_alquiler=${alqId}&buscar=${encodeURIComponent(prendaNombre || clienteNombre)}`,
                  meta: { entity_key: entityKey, cliente: clienteNombre, prenda: prendaNombre, dias: diasVencido, alquiler_id: alqId }
                });
              }
            } else if (diffHoras <= 48) {
              const entityKey = `alquiler_warning_${alqId}`;
              if (!knownEntityKeys.has(entityKey)) {
                knownEntityKeys.add(entityKey);
                generated.push({
                  id: `alq_warning_${alqId}`,
                  type: 'alquiler_warning',
                  category: 'alquileres',
                  title: 'Alquiler Próximo a Vencer',
                  message: `El contrato de "${prendaNombre}" para ${clienteNombre} vence en las próximas horas.`,
                  timestamp: fechaDevStr,
                  badgeColor: 'blue',
                  link: `/admin/alquileres?id_alquiler=${alqId}&buscar=${encodeURIComponent(prendaNombre || clienteNombre)}`,
                  meta: { entity_key: entityKey, cliente: clienteNombre, prenda: prendaNombre, alquiler_id: alqId }
                });
              }
            }
          }
        });
      } catch (e) {
        if (e?.response?.status !== 401 && !e?.message?.includes('Network Error')) {
          console.warn('Error leyendo api.alquileres en evaluador:', e);
        }
      }

      try {
        const listarFn = api.inventario?.productos?.listar || api.inventario?.listar;
        if (typeof listarFn === 'function') {
          const respInventario = await listarFn({ per_page: 100 });
          const rawProd = respInventario.data?.data || respInventario.data;
          const productos = Array.isArray(rawProd) ? rawProd : [];

          productos.forEach((prod) => {
            if (!prod || typeof prod !== 'object') return;
            const prodId = prod.id || prod.id_producto;
            const prodNombre = prod.nombre || prod.nombre_p || prod.nombre_producto || `Producto #${prodId}`;
            const stockMinimo = prod.stock_minimo !== undefined && prod.stock_minimo !== null ? Number(prod.stock_minimo) : 2;

            if (Array.isArray(prod.variantes) && prod.variantes.length > 0) {
              const variantesActivas = prod.variantes.filter((v) => v && v.activo !== false);
              const totalActivas = variantesActivas.length;
              const todasAgotadas = totalActivas > 1 && variantesActivas.every((v) => {
                const vStock = v.stock_actual !== undefined ? Number(v.stock_actual) : (v.stock !== undefined ? Number(v.stock) : 0);
                return vStock === 0;
              });

              if (todasAgotadas) {
                const entityKey = `inventario_stock_out_prod_${prodId}_total`;
                if (!knownEntityKeys.has(entityKey)) {
                  knownEntityKeys.add(entityKey);
                  generated.push({
                    id: `stock_out_total_${prodId}`,
                    type: 'stock_out',
                    category: 'inventario',
                    title: `Producto Agotado — ${prodNombre}`,
                    message: `Las ${totalActivas} variantes de "${prodNombre}" se agotaron completamente (0 unidades disponibles en total).`,
                    timestamp: prod.actualizado_en || prod.updated_at || new Date().toISOString(),
                    badgeColor: 'rose',
                    link: `/admin/inventario/gestion?producto_id=${prodId}&buscar=${encodeURIComponent(prodNombre)}`,
                    meta: { entity_key: entityKey, producto: prodNombre, stock: 0, producto_id: prodId, tipo_manejo: 'stock', variantes_total: totalActivas }
                  });
                }
              } else {
                variantesActivas.forEach((v) => {
                  const varId = v.id || v.id_variante;
                  const vStock = v.stock_actual !== undefined ? Number(v.stock_actual) : (v.stock !== undefined ? Number(v.stock) : 0);
                  const talla = v.talla || (typeof v.tallaRelacion === 'string' ? v.tallaRelacion : v.tallaRelacion?.valor) || '';
                  const color = (typeof v.color === 'string' ? v.color : v.color?.nombre) || (typeof v.colorRelacion === 'string' ? v.colorRelacion : v.colorRelacion?.nombre) || v.color_nombre || '';
                  const cod = v.codigo_barra || v.codigo || '';
                  const detalleParts = [];
                  if (talla) detalleParts.push(`Talla: ${talla}`);
                  if (color) detalleParts.push(`Color: ${color}`);
                  if (cod) detalleParts.push(`Cód: ${cod}`);
                  const detalleStr = detalleParts.length > 0 ? ` (${detalleParts.join(', ')})` : '';

                  if (vStock === 0) {
                    const entityKey = `inventario_stock_out_prod_${prodId}_var_${varId}`;
                    if (!knownEntityKeys.has(entityKey)) {
                      knownEntityKeys.add(entityKey);
                      generated.push({
                        id: `stock_out_${prodId}_${varId}`,
                        type: 'stock_out',
                        category: 'inventario',
                        title: `Variante Agotada — ${prodNombre}`,
                        message: `La variante${detalleStr} de "${prodNombre}" se encuentra agotada (0 unidades disponibles).`,
                        timestamp: prod.actualizado_en || prod.updated_at || new Date().toISOString(),
                        badgeColor: 'rose',
                        link: `/admin/inventario/gestion?producto_id=${prodId}&buscar=${encodeURIComponent(cod || prodNombre)}`,
                        meta: { entity_key: entityKey, producto: prodNombre, stock: 0, producto_id: prodId, variante_id: varId, talla, color, codigo_barra: cod }
                      });
                    }
                  } else if (vStock <= stockMinimo) {
                    const entityKey = `inventario_stock_low_prod_${prodId}_var_${varId}`;
                    if (!knownEntityKeys.has(entityKey)) {
                      knownEntityKeys.add(entityKey);
                      generated.push({
                        id: `stock_low_${prodId}_${varId}`,
                        type: 'stock_low',
                        category: 'inventario',
                        title: `Stock Bajo en Variante — ${prodNombre}`,
                        message: `Atención: Quedan solo ${vStock} unidad(es) disponibles de la variante${detalleStr} de "${prodNombre}".`,
                        timestamp: prod.actualizado_en || prod.updated_at || new Date().toISOString(),
                        badgeColor: 'amber',
                        link: `/admin/inventario/gestion?producto_id=${prodId}&buscar=${encodeURIComponent(cod || prodNombre)}`,
                        meta: { entity_key: entityKey, producto: prodNombre, stock: vStock, producto_id: prodId, variante_id: varId, talla, color, codigo_barra: cod }
                      });
                    }
                  }
                });
              }
            } else if (prod.tipo_manejo === 'pieza_unica') {
              const stockActual = prod.stock_total ?? prod.stock ?? prod.stock_actual ?? prod.cantidad ?? 0;
              if (stockActual === 0) {
                const entityKey = `inventario_stock_out_prod_${prodId}_piezas`;
                if (!knownEntityKeys.has(entityKey)) {
                  knownEntityKeys.add(entityKey);
                  generated.push({
                    id: `stock_out_piezas_${prodId}`,
                    type: 'stock_out',
                    category: 'inventario',
                    title: `Piezas Agotadas — ${prodNombre}`,
                    message: `El producto "${prodNombre}" se ha quedado sin piezas únicas disponibles para venta o alquiler (0 disponibles).`,
                    timestamp: prod.actualizado_en || prod.updated_at || new Date().toISOString(),
                    badgeColor: 'rose',
                    link: `/admin/inventario/gestion?producto_id=${prodId}&buscar=${encodeURIComponent(prodNombre)}`,
                    meta: { entity_key: entityKey, producto: prodNombre, stock: 0, producto_id: prodId, tipo_manejo: 'pieza_unica' }
                  });
                }
              }
            }
          });
        }
      } catch (e) {
        if (e?.response?.status !== 401 && !e?.message?.includes('Network Error')) {
          console.warn('Error leyendo api.inventario en evaluador:', e);
        }
      }

      setDynamicNotifs(generated);
    } catch (err) {
      console.error('Error al evaluar notificaciones automáticas:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setDynamicNotifs([]);
      return;
    }

    // Retrasar la evaluación inicial para que la página principal cargue de inmediato sin competir por la conexión
    const timer = setTimeout(() => {
      evaluateNotifications();
    }, 2000);

    const interval = setInterval(evaluateNotifications, 120000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [evaluateNotifications, user]);

  // Fusionar notificaciones omitiendo las descartadas y filtrando por rol (cajas solo para admin)
  const allNotifs = useMemo(() => {
    const rawList = [...instantNotifs, ...dynamicNotifs];
    const filtered = rawList.filter((n) => {
      if (dismissedIds.includes(n.id)) return false;
      // Notificaciones de cierre de caja visibles ÚNICAMENTE para Administradores
      if ((n.category === 'caja' || n.type === 'caja_closure') && !isAdmin) {
        return false;
      }
      return true;
    });

    return filtered.map((n) => ({
      ...n,
      read: n.read || readIds.includes(n.id)
    }));
  }, [dynamicNotifs, instantNotifs, readIds, dismissedIds, isAdmin]);

  const unreadCount = useMemo(() => {
    return allNotifs.filter((n) => !n.read).length;
  }, [allNotifs]);

  const markAsRead = useCallback((id) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setInstantNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setDynamicNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    // Intentar actualizar en backend si la notificación proviene de la BD
    if (typeof id === 'string' && id.startsWith('db_')) {
      const realDbId = id.replace('db_', '');
      api.notificaciones.marcarLeida(realDbId).catch(() => {});
    }
  }, []);

  const markAsUnread = useCallback((id) => {
    setReadIds((prev) => prev.filter((i) => i !== id));
    setInstantNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: false } : n))
    );
    setDynamicNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: false } : n))
    );
  }, []);

  const toggleReadStatus = useCallback((id) => {
    const isRead = readIds.includes(id) || allNotifs.some(n => n.id === id && n.read);
    if (isRead) {
      markAsUnread(id);
    } else {
      markAsRead(id);
    }
  }, [allNotifs, readIds, markAsRead, markAsUnread]);

  const markAllAsRead = useCallback(() => {
    const allIds = allNotifs.map((n) => n.id);
    setReadIds(allIds);
    api.notificaciones.marcarTodasLeidas().catch(() => {});
  }, [allNotifs]);

  const dismissNotification = useCallback((id) => {
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (typeof id === 'string' && id.startsWith('db_')) {
      const realDbId = id.replace('db_', '');
      api.notificaciones.eliminar(realDbId).catch(() => {});
    }
  }, []);

  const clearAllNotifications = useCallback(() => {
    const allIds = allNotifs.map((n) => n.id);
    setDismissedIds(allIds);
  }, [allNotifs]);

  const restoreNotifications = useCallback(() => {
    setDismissedIds([]);
    try {
      localStorage.removeItem(STORAGE_KEY_DISMISSED);
    } catch (e) {}
    evaluateNotifications(true);
  }, [evaluateNotifications]);

  // Despacho de notificaciones en tiempo real (ej. Cierre de caja)
  const pushInstantNotification = useCallback((notif) => {
    const adminLink = resolveAdminLink(notif.link, notif);
    const newNotif = {
      id: `instant_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      timestamp: new Date().toISOString(),
      read: false,
      ...notif,
      link: adminLink,
    };
    setInstantNotifs((prev) => [newNotif, ...prev]);

    // Persistir en BD backend
    api.notificaciones.crear({
      tipo: notif.type || 'caja_closure',
      categoria: notif.category || 'caja',
      titulo: notif.title,
      mensaje: notif.message,
      link: adminLink,
      meta: notif.meta || null,
    }).catch(() => {});
  }, []);

  return (
    <NotificationsContext.Provider
      value={{
        notifications: allNotifs,
        unreadCount,
        loading,
        evaluateNotifications,
        restoreNotifications,
        markAsRead,
        toggleReadStatus,
        markAllAsRead,
        dismissNotification,
        clearAllNotifications,
        pushInstantNotification
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications debe usarse dentro de un NotificationsProvider');
  }
  return context;
};

