import { SITE } from '@/web/config/site';
import { formatearPrecio } from '@/web/lib/format';

/**
 * Normaliza un número telefónico y retorna un enlace wa.me.
 * Retorna null si el teléfono está vacío o no es válido.
 */
export function linkWhatsApp(telefono, mensaje = '') {
  if (!telefono) return null;
  const limpio = String(telefono).replace(/\D/g, '');
  if (!limpio) return null;
  const base = `https://wa.me/${limpio}`;
  return mensaje ? `${base}?text=${encodeURIComponent(mensaje)}` : base;
}

/** Construye un enlace wa.me con el mensaje ya codificado. */
export function construirEnlaceWhatsApp(mensaje = '', numero) {
  return linkWhatsApp(numero, mensaje);
}

export const MENSAJES = {
  general: () =>
    `Hola ${SITE.nombre}, me gustaría recibir más información sobre sus prendas.`,

  asesora: () =>
    `Hola ${SITE.nombre}, quisiera que una asesora me ayude a elegir una prenda.`,

  producto: (producto) =>
    producto
      ? `Hola ${SITE.nombre}, me interesa "${producto.nombre}" (ID ${producto.id}) — ${formatearPrecio(producto.precioVenta)}. ¿Está disponible?`
      : MENSAJES.general(),

  categoria: (nombre) =>
    `Hola ${SITE.nombre}, quisiera ver las opciones disponibles en ${nombre}.`,
};

export const enlaceWhatsAppGeneral = (telefono) => construirEnlaceWhatsApp(MENSAJES.general(), telefono);
export const enlaceWhatsAppAsesora = (telefono) => construirEnlaceWhatsApp(MENSAJES.asesora(), telefono);

/**
 * Construye el mensaje estructurado para el flujo de Checkout de Gianna:
 * - Código integrado directamente al lado de cada producto.
 * - Productos y Totales primero, seguidos por los datos del cliente.
 */
export function construirMensajePedidoWeb({
  codigo,
  cliente: { nombre, telefono, correo, ciudad, zona, direccion, destino, metodoPago },
  items = [],
  subtotal = 0,
}) {
  const lineasProductos = items.map((item) => {
    const precioUnitario = Number(item.precio ?? item.precioVenta ?? 0);
    const itemSubtotal = precioUnitario * (item.cantidad || 1);
    const detalleModalidad = item.modalidad === 'alquiler' ? ' [Alquiler]' : '';
    const detalleCodigo = item.codigoBarra ? ` [Cód: ${item.codigoBarra}]` : '';
    const detalleTalla = item.talla && item.talla !== 'Única' ? ` (Talla: ${item.talla})` : '';
    const detalleColor = item.color ? ` (Color: ${item.color})` : '';
    const subtotalStr = Number.isInteger(itemSubtotal) ? `${itemSubtotal}` : itemSubtotal.toFixed(2);
    return `• ${item.nombre}${detalleCodigo}${detalleTalla}${detalleColor}${detalleModalidad} ×${item.cantidad} — Bs ${subtotalStr}`;
  });

  const subtotalStr = Number.isInteger(Number(subtotal)) ? `${subtotal}` : Number(subtotal).toFixed(2);
  const metodoPagoStr = String(metodoPago || '').toLowerCase().includes('qr') ? 'QR Simple' : 'Efectivo';

  // Construir bloque de envío (estructurado si disponible, texto plano como fallback)
  const lineasEnvio = [];
  if (ciudad) {
    lineasEnvio.push(`   Ciudad: ${ciudad}`);
    if (zona) lineasEnvio.push(`   Zona: ${zona}`);
    if (direccion) lineasEnvio.push(`   Dirección: ${direccion}`);
  } else if (destino) {
    lineasEnvio.push(`   ${destino}`);
  }

  const partes = [
    `Hola Gianna Moda 👗`,
    `Nuevo pedido web`,
    '',
    'Productos',
    ...lineasProductos,
    '',
    `Subtotal: Bs ${subtotalStr}`,
    `Total: Bs ${subtotalStr} (envío a coordinar)`,
    '',
    'Datos del cliente',
    `Nombre: ${nombre}`,
    `Teléfono: ${telefono}`,
    ...(correo ? [`Correo: ${correo}`] : []),
    `📍 Envío a:`,
    ...lineasEnvio,
    `Pago: ${metodoPagoStr}`,
    '',
    'Pedido registrado en el sitio — confirmar con la clienta.'
  ];

  return partes.join('\n');
}


/**
 * Genera el enlace wa.me para el pedido completo.
 */
export function linkPedidoWhatsApp(telefonoDestino, datosPedido) {
  const mensaje = construirMensajePedidoWeb(datosPedido);
  return linkWhatsApp(telefonoDestino, mensaje);
}
