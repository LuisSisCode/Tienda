import { formatearPrecio, crearSlug } from './format';

export const SUBTITULO_GENERAL = 'Explorá nuestro catálogo de fajas colombianas, ropa brasilera, lencería, calzados, carteras y vestidos de gala en venta y alquiler.';

export function formatearBs(valor) {
  return formatearPrecio(valor);
}

/**
 * Filtra los productos en memoria según categoría, subcategoría y texto de búsqueda.
 * El filtrado es 100% dinámico basado en los slugs generados directamente de la BD.
 */
export function filtrarProductos(productos, { categoriaSlug = '', subcategoriaSlug = '', texto = '' } = {}) {
  if (!Array.isArray(productos)) return [];

  const textoLimpio = texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const catSlugLimpio = categoriaSlug ? crearSlug(categoriaSlug) : '';
  const subSlugLimpio = subcategoriaSlug ? crearSlug(subcategoriaSlug) : '';

  return productos.filter((producto) => {
    // 1. Filtro dinámico por Categoría Principal / Inventario de la BD
    if (catSlugLimpio) {
      const pInvSlug = producto.inventarioSlug || (producto.inventario ? crearSlug(producto.inventario) : '');
      const pCatSlug = producto.categoriaSlug || (producto.categoria ? crearSlug(producto.categoria) : '');
      const pSubSlug = producto.subcategoriaSlug || (producto.subcategoria ? crearSlug(producto.subcategoria) : '');

      let coincideCat = false;

      // Si se consulta la categoría combinada "Ropa colombiana y brasilera"
      if (catSlugLimpio === 'ropa-colombiana-y-brasilera') {
        coincideCat =
          pInvSlug === 'ropa-colombiana' ||
          pInvSlug === 'ropa-brasilera' ||
          pInvSlug === 'ropa-colombiana-y-brasilera' ||
          pCatSlug === 'ropa-colombiana' ||
          pCatSlug === 'ropa-brasilera' ||
          pCatSlug === 'ropa-colombiana-y-brasilera';
      } else {
        // Coincidencia exacta por slug oficial de la base de datos (sin adivinanzas de texto)
        coincideCat =
          pInvSlug === catSlugLimpio ||
          pCatSlug === catSlugLimpio ||
          pSubSlug === catSlugLimpio;
      }

      if (!coincideCat) {
        return false;
      }
    }

    // 2. Filtro por Subcategoría
    if (subSlugLimpio) {
      const pSubSlug = producto.subcategoriaSlug || (producto.subcategoria ? crearSlug(producto.subcategoria) : '');
      if (pSubSlug !== subSlugLimpio) {
        return false;
      }
    }

    // Filtro por búsqueda de texto (nombre, categoría, subcategoría, descripción, sku)
    if (textoLimpio) {
      const normalizar = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      const nombre = normalizar(producto.nombre);
      const descripcion = normalizar(producto.descripcion);
      const categoria = normalizar(producto.categoria);
      const subcategoria = normalizar(producto.subcategoria);
      const sku = normalizar(producto.id ? `gia-${producto.id}` : '');

      const coincide =
        nombre.includes(textoLimpio) ||
        descripcion.includes(textoLimpio) ||
        categoria.includes(textoLimpio) ||
        subcategoria.includes(textoLimpio) ||
        sku.includes(textoLimpio);

      if (!coincide) {
        return false;
      }
    }

    return true;
  });
}

