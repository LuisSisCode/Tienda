export function urlProducto(id) {
  const baseUrl = typeof window !== 'undefined'
    ? window.location.origin
    : (import.meta.env.VITE_SITE_URL || 'http://localhost:5173');
  return `${baseUrl}/producto/${id}`;
}
