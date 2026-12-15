import { apiFetch } from './client';

/**
 * Obtiene las categorías del inventario desde la API (datos crudos).
 */
export async function getCategorias(opciones = {}) {
  try {
    const { limite, ...rest } = opciones;
    const data = await apiFetch('/categorias', { params: rest });
    const list = data || [];
    return typeof limite === 'number' ? list.slice(0, limite) : list;
  } catch (error) {
    console.error('Error al obtener las categorías de la API:', error);
    return [];
  }
}
