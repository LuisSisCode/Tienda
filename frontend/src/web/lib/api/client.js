/**
 * Cliente HTTP base de la API pública.
 * Todo `lib/api/*` pasa por aquí: una sola URL y un solo manejo de errores.
 */

export const API_URL =
  import.meta.env.VITE_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/public';

export class ApiError extends Error {
  constructor(mensaje, { status = 0, url = '' } = {}) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
    this.url = url;
  }
}

function construirUrl(ruta, params = {}) {
  const base = `${API_URL}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
  const query = new URLSearchParams();

  Object.entries(params).forEach(([clave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') {
      query.set(clave, String(valor));
    }
  });

  const cadena = query.toString();
  return cadena ? `${base}?${cadena}` : base;
}

/**
 * @param {string} ruta - Ej. '/catalogo'
 * @param {Object} opciones
 * @param {Object} [opciones.params]  - Query params
 * @param {AbortSignal} [opciones.signal]
 * @returns {Promise<any>} El contenido de `data` de la respuesta
 */
export async function apiFetch(ruta, { params, signal } = {}) {
  const url = construirUrl(ruta, params);

  const opciones = {
    headers: { Accept: 'application/json' },
    signal,
  };

  let res;
  try {
    res = await fetch(url, opciones);
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }
    throw new ApiError('No se pudo conectar con el servidor.', { url });
  }

  if (!res.ok) {
    throw new ApiError(`La API respondió con estado ${res.status}.`, {
      status: res.status,
      url,
    });
  }

  let json;
  try {
    json = await res.json();
  } catch {
    throw new ApiError('La respuesta del servidor no es JSON válido.', {
      status: res.status,
      url,
    });
  }

  // El backend responde { success, data }
  if (json && typeof json === 'object' && 'success' in json) {
    if (!json.success) {
      throw new ApiError(json.message || 'La API devolvió una respuesta fallida.', {
        status: res.status,
        url,
      });
    }
    return json.data;
  }

  return json;
}
