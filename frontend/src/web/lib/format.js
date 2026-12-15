import { SITE } from '@/web/config/site';

/**
 * Convierte a número de forma segura. La API puede devolver los precios
 * como string ("350.00"), así que nunca confiamos en el tipo.
 */
export function aNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : null;
  }
  return null;
}

/** Formatea un precio en la moneda de la tienda: "Bs 350" */
export function formatearPrecio(valor, { conMoneda = true } = {}) {
  const numero = aNumero(valor);

  if (numero === null) return conMoneda ? `${SITE.moneda} —` : '—';

  const formateado = new Intl.NumberFormat(SITE.locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numero);

  return conMoneda ? `${SITE.moneda} ${formateado}` : formateado;
}

/** "Vestido de Noche" → "vestido-de-noche" */
export function crearSlug(texto = '') {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function truncar(texto = '', maximo = 80) {
  const limpio = String(texto).trim();
  return limpio.length <= maximo ? limpio : `${limpio.slice(0, maximo).trimEnd()}…`;
}

export function capitalizar(texto = '') {
  const limpio = String(texto).trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : '';
}

