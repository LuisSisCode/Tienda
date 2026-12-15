/** Une clases de Tailwind ignorando valores falsy. */
export function cn(...clases) {
  return clases.flat().filter(Boolean).join(' ');
}

export default cn;
