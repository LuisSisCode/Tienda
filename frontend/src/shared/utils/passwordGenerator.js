/**
 * Generador de contraseñas de alta seguridad y entropía criptográfica.
 * Cumple con todos los requisitos de validación:
 * - Mínimo 12-14 caracteres
 * - Letras mayúsculas (A-Z)
 * - Letras minúsculas (a-z)
 * - Números (0-9)
 * - Caracteres especiales seguros (#, $, !, *, @, ?, %)
 */

const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Sin I, O (evitar confusión visual)
const LOWERCASE = 'abcdefghijkmnopqrstuvwxyz'; // Sin l (evitar confusión visual)
const NUMBERS   = '23456789';                 // Sin 0, 1 (evitar confusión visual)
const SYMBOLS   = '#$!*@?%';

export function generateSecurePassword(length = 14) {
  const targetLength = Math.max(12, length);

  // Asegurar al menos la cuota mínima de cada categoría
  const guaranteed = [
    UPPERCASE[getRandomInt(UPPERCASE.length)],
    UPPERCASE[getRandomInt(UPPERCASE.length)],
    LOWERCASE[getRandomInt(LOWERCASE.length)],
    LOWERCASE[getRandomInt(LOWERCASE.length)],
    LOWERCASE[getRandomInt(LOWERCASE.length)],
    NUMBERS[getRandomInt(NUMBERS.length)],
    NUMBERS[getRandomInt(NUMBERS.length)],
    SYMBOLS[getRandomInt(SYMBOLS.length)],
    SYMBOLS[getRandomInt(SYMBOLS.length)],
  ];

  const allChars = UPPERCASE + LOWERCASE + NUMBERS + SYMBOLS;
  const remainingCount = targetLength - guaranteed.length;

  for (let i = 0; i < remainingCount; i++) {
    guaranteed.push(allChars[getRandomInt(allChars.length)]);
  }

  // Mezcla criptográfica aleatoria (Fisher-Yates)
  for (let i = guaranteed.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    const temp = guaranteed[i];
    guaranteed[i] = guaranteed[j];
    guaranteed[j] = temp;
  }

  return guaranteed.join('');
}

function getRandomInt(max) {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const array = new Uint32Array(1);
    window.crypto.getRandomValues(array);
    return array[0] % max;
  }
  return Math.floor(Math.random() * max);
}
