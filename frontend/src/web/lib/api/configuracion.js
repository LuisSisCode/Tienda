import { apiFetch } from './client';

/**
 * Obtiene la configuración pública de la tienda.
 */
export async function getConfiguracion() {
  try {
    const data = await apiFetch('/configuracion');
    return data || {};
  } catch (error) {
    console.error('Error al obtener la configuración de la tienda:', error);
    return {};
  }
}
