import { apiFetch } from './client';
import { normalizarProductos, normalizarProductoDetalle } from '@/web/lib/mappers/producto';

/**
 * Obtiene la lista del catálogo desde la API.
 */
export async function getCatalogo(filtros = {}) {
  try {
    const data = await apiFetch('/catalogo', { params: filtros });
    return normalizarProductos(data);
  } catch (error) {
    console.error('Error al obtener el catálogo:', error);
    return [];
  }
}

/**
 * Obtiene el detalle de un producto específico.
 */
export async function getProducto(id) {
  try {
    const data = await apiFetch(`/catalogo/${id}`);
    if (!data) return null;
    return normalizarProductoDetalle(data);
  } catch (error) {
    console.error(`Error al obtener el producto con ID ${id}:`, error);
    return null;
  }
}

/**
 * Obtiene productos relacionados de un producto.
 */
export async function getRelacionados(id) {
  try {
    const data = await apiFetch(`/catalogo/${id}/relacionados`);
    return normalizarProductos(data);
  } catch (error) {
    console.error(`Error al obtener relacionados para ID ${id}:`, error);
    return [];
  }
}

/**
 * Obtiene novedades limitadas por un número de cantidad/límite.
 */
export async function getNovedades(limite = 8) {
  try {
    const data = await apiFetch('/novedades', { params: { limite } });
    return normalizarProductos(data);
  } catch (error) {
    console.error('Error al obtener las novedades:', error);
    return [];
  }
}
