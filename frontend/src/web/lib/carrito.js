import { SITE } from '@/web/config/site';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import { urlProducto } from '@/web/lib/urls';

const CLAVE = 'ag_carrito_v1';

let estado = { items: [], abierto: false };
let listeners = new Set();

/**
 * Identidad de lÃ­nea: producto + tipo ("pieza" / "variante") + id de la unidad + modalidad.
 */
function claveItem({ id, tipo, idPieza, idVariante, modalidad }) {
  return [
    id,
    tipo || 'variante',
    idPieza || idVariante || '-',
    modalidad || 'compra'
  ].join('|');
}

/**
 * Valida y normaliza un Ã­tem individual de localStorage.
 * Si el Ã­tem estÃ¡ corrupto o le faltan campos esenciales, retorna null para descartarlo.
 */
function validarItemCarrito(item) {
  if (!item || typeof item !== 'object') return null;
  if (item.id === null || item.id === undefined) return null;
  if (!item.nombre || typeof item.nombre !== 'string') return null;

  const cantidad = Number(item.cantidad);
  if (!Number.isFinite(cantidad) || cantidad < 1) return null;

  const precioRaw = (item.precio !== undefined && item.precio !== null)
    ? item.precio
    : (item.precioVenta ?? item.precioOriginal ?? item.precioAlquiler ?? 0);
  const precio = Number(precioRaw);
  const precioValido = Number.isFinite(precio) ? precio : 0;

  let tallaFinal = item.talla;
  if (!tallaFinal) {
    if (item.piezaUnica) {
      tallaFinal = 'Única';
    } else if (Array.isArray(item.opciones) && item.opciones.length > 0) {
      tallaFinal = item.opciones.find((o) => o.talla)?.talla || 'S';
    } else {
      tallaFinal = 'S';
    }
  }

  let colorFinal = item.color;
  if (!colorFinal && Array.isArray(item.opciones) && item.opciones.length > 0) {
    colorFinal = item.opciones.find((o) => o.color)?.color || null;
  }

  return {
    ...item,
    id: item.id,
    nombre: String(item.nombre),
    precio: precioValido,
    precioVenta: item.precioVenta ?? precioValido,
    cantidad: Math.floor(cantidad),
    modalidad: item.modalidad === 'alquiler' ? 'alquiler' : 'compra',
    talla: tallaFinal,
    color: colorFinal,
    tipo: item.tipo === 'pieza' ? 'pieza' : 'variante',
    codigoBarra: item.codigoBarra || item.codigo_barra || item.codigo_barras || item.codigo || null,
    foto: item.foto || item.imagen || null,
    imagen: item.imagen || item.foto || null,
  };
}

function leerStorage() {
  if (typeof window === 'undefined') return [];
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (!crudo) return [];
    const datos = JSON.parse(crudo);
    if (!Array.isArray(datos)) {
      console.warn('Estructura de carrito corrupta en localStorage (no es array). Reseteando a vacío.');
      return [];
    }

    const validos = [];
    for (const item of datos) {
      const limpio = validarItemCarrito(item);
      if (limpio) {
        validos.push(limpio);
      } else {
        console.warn('Ítem descartado del carrito por datos corruptos o incompatibles:', item);
      }
    }
    return validos;
  } catch (err) {
    console.warn('Error leyendo carrito de localStorage:', err.message);
    return [];
  }
}

function guardarStorage(items) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(items));
  } catch {
    /* modo privado / cuota llena: el carrito sigue funcionando en memoria */
  }
}

function emitir(siguiente) {
  estado = siguiente;
  listeners.forEach((fn) => fn());
}

/* ---------- API del store (para useSyncExternalStore) ---------- */

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() {
  return estado;
}

const SNAPSHOT_SERVIDOR = { items: [], abierto: false };
export function getServerSnapshot() {
  return SNAPSHOT_SERVIDOR;
}

export function hidratar() {
  const items = leerStorage();
  if (items.length > 0) emitir({ ...estado, items });
}

/* ---------- Acciones ---------- */

export function agregar(producto, { cantidad = 1, modalidad } = {}) {
  if (!producto) return;

  const mod = modalidad || producto.modalidad || 'compra';
  const precioBase = mod === 'alquiler'
    ? (producto.precioAlquiler ?? producto.precio ?? producto.precioVenta ?? 0)
    : (producto.precio ?? producto.precioVenta ?? producto.precioOriginal ?? 0);
  const precio = Number(precioBase) || 0;

  // Inferir Talla por defecto si no está especificada
  let tallaFinal = producto.talla;
  if (!tallaFinal) {
    if (producto.piezaUnica) {
      tallaFinal = 'Única';
    } else if (Array.isArray(producto.opciones) && producto.opciones.length > 0) {
      tallaFinal = producto.opciones.find((o) => o.talla)?.talla || 'S';
    } else {
      tallaFinal = 'S';
    }
  }

  // Inferir Color por defecto si no está especificado
  let colorFinal = producto.color;
  if (!colorFinal && Array.isArray(producto.opciones) && producto.opciones.length > 0) {
    colorFinal = producto.opciones.find((o) => o.color)?.color || null;
  }

  const itemListo = {
    ...producto,
    precio,
    precioVenta: producto.precioVenta ?? precio,
    modalidad: mod,
    talla: tallaFinal,
    color: colorFinal,
    codigoBarra: producto.codigoBarra || producto.codigo_barra || producto.codigo_barras || producto.codigo || null,
    foto: producto.foto || producto.imagen || null,
    imagen: producto.imagen || producto.foto || null,
  };

  const qty = itemListo.tipo === 'pieza' ? 1 : cantidad;
  const clave = claveItem(itemListo);
  const existente = estado.items.find((i) => claveItem(i) === clave);

  const items = existente
    ? estado.items.map((i) =>
        claveItem(i) === clave
          ? { ...i, cantidad: i.tipo === 'pieza' ? 1 : i.cantidad + qty }
          : i
      )
    : [...estado.items, { ...itemListo, cantidad: qty }];

  guardarStorage(items);
  emitir({ items, abierto: false });
}

export function cambiarCantidad(clave, delta) {
  const items = estado.items
    .map((i) => {
      if (claveItem(i) === clave) {
        const nuevaCantidad = i.cantidad + delta;
        if (i.tipo === 'pieza' && nuevaCantidad > 1) {
          return { ...i, cantidad: 1 };
        }
        return { ...i, cantidad: nuevaCantidad };
      }
      return i;
    })
    .filter((i) => i.cantidad > 0);

  guardarStorage(items);
  emitir({ ...estado, items });
}

export function quitar(clave) {
  const items = estado.items.filter((i) => claveItem(i) !== clave);
  guardarStorage(items);
  emitir({ ...estado, items });
}

export function vaciar() {
  guardarStorage([]);
  emitir({ ...estado, items: [] });
}

export function abrirPanel() {
  emitir({ ...estado, abierto: true });
}

export function cerrarPanel() {
  emitir({ ...estado, abierto: false });
}

/* ---------- Derivados ---------- */

export { claveItem };

export function cantidadTotal(items) {
  return items.reduce((suma, i) => suma + i.cantidad, 0);
}

/** Total compras: solo suma los que tienen modalidad "compra". */
export function totalCompras(items) {
  return items
    .filter((i) => i.modalidad === 'compra')
    .reduce((suma, i) => suma + (Number(i.precio) || 0) * i.cantidad, 0);
}

/** Arma el mensaje del pedido de WhatsApp. */
export function linkPedido(items, telefono) {
  const lineas = items.map((i) => {
    const esAlquiler = i.modalidad === 'alquiler';
    
    const detalles = [
      `Modalidad: ${esAlquiler ? 'Alquiler' : 'Compra'}`,
      i.talla ? `Talla: ${i.talla}` : null,
      i.color ? `Color: ${i.color}` : null,
      `Cantidad: ${i.cantidad}`,
      !esAlquiler && i.precio ? `Precio: ${SITE.moneda} ${i.precio}` : null,
      !esAlquiler && i.precio ? `Subtotal: ${SITE.moneda} ${Number(i.precio) * i.cantidad}` : null,
      `Link: ${urlProducto(i.id)}`
    ].filter(Boolean);

    return `• ${i.nombre}\n${detalles.map(d => `  ${d}`).join('\n')}`;
  });

  const total = totalCompras(items);
  const tieneAlquiler = items.some((i) => i.modalidad === 'alquiler');

  const partesMensaje = [];
  
  partesMensaje.push(`Hola, quiero comprar estos productos de ${SITE.nombre}:`);
  partesMensaje.push('');
  partesMensaje.push(lineas.join('\n\n'));
  
  if (total > 0) {
    partesMensaje.push('');
    partesMensaje.push(`Total compras: ${SITE.moneda} ${total}`);
  }

  if (tieneAlquiler) {
    partesMensaje.push('');
    partesMensaje.push('* Los ítems en modalidad de Alquiler se cotizarán formalmente al confirmar el pedido.');
  }

  const baseUrl = typeof window !== 'undefined'
    ? window.location.origin
    : (import.meta.env.VITE_SITE_URL || 'http://localhost:3000');

  partesMensaje.push('');
  partesMensaje.push(`Desde: ${baseUrl}`);

  const mensaje = partesMensaje.join('\n');

  return linkWhatsApp(telefono, mensaje);
}

