import { apiFetch } from './client';

/**
 * Obtiene los slides activos para el Hero de la tienda pública.
 */
export async function getHeroSlides() {
  try {
    const res = await apiFetch('/hero');
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.slides)) return res.slides;
    return [];
  } catch (error) {
    console.error('Error al obtener hero slides:', error);
    return [];
  }
}

/**
 * Obtiene las colecciones activas para la home pública.
 */
export async function getColecciones() {
  try {
    const res = await apiFetch('/colecciones');
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.colecciones)) return res.colecciones;
    return [];
  } catch (error) {
    console.error('Error al obtener colecciones:', error);
    return [];
  }
}
