/**
 * @file currency.js
 * @description Utilidad centralizada de formateo de moneda para American Gianna.
 *
 * Convención adoptada: PUNTO decimal ("Bs 320.50"), consistente con:
 *   - Los valores que devuelve el backend Laravel (PHP number_format con punto)
 *   - El estándar internacional BOB en contextos de negocio
 *
 * Usar formatBs() en TODOS los componentes. No concatenar "Bs" manualmente.
 *
 * @example
 *   formatBs(320)      → "Bs 320.50"
 *   formatBs('85.50')  → "Bs 85.50"
 *   formatBs(null)     → "Bs 0.00"
 */
export const formatBs = (amount) => {
  const num = parseFloat(amount) || 0;
  return `Bs ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Alias semántico — devuelve exactamente lo mismo que formatBs.
 */
export const formatCurrency = formatBs;
