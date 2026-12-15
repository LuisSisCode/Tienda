import { crearSlug } from '@/web/lib/format';

/**
 * Normaliza una sola categoría de inventario (con sus subcategorías).
 */
export function normalizarCategoria(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;

  const subcategoriasRaw = Array.isArray(bruto.categorias) ? bruto.categorias : [];
  const subcategorias = subcategoriasRaw.map((sub) => ({
    id: sub.id_categoria ?? sub.id ?? null,
    nombre: sub.nombre ?? '',
    slug: crearSlug(sub.nombre),
    totalProductos: Number(sub.total_productos ?? 0),
  }));

  const totalProductos = subcategorias.reduce((sum, sub) => sum + sub.totalProductos, 0);

  return {
    id: bruto.id_inventario ?? bruto.id ?? null,
    nombre: bruto.nombre ?? '',
    slug: crearSlug(bruto.nombre),
    foto: bruto.foto ?? null,
    descripcion: bruto.descripcion ?? null,
    totalProductos,
    subcategorias,
  };
}

/**
 * Normaliza un listado completo de categorías.
 */
export function normalizarCategorias(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.map(normalizarCategoria).filter(Boolean);
}

