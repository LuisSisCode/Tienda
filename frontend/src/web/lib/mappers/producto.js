import { aNumero, crearSlug } from '@/web/lib/format';

/**
 * Traduce el producto crudo de la vista `mv_catalogo_web` al modelo
 * que consume la UI. Aquí — y SOLO aquí — se resuelve la diferencia
 * entre `nombre_p` (base de datos) y `nombre` (posible Resource futuro).
 * Ningún componente debe volver a tocar los nombres crudos de campo.
 */
export function normalizarProducto(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;

  const id = bruto.id_producto ?? bruto.id ?? null;
  const nombre = bruto.nombre_p ?? bruto.nombre ?? 'Prenda sin nombre';
  const inventarioNombre = bruto.inventario ?? 'Sin categoría';
  const subcategoriaNombre = bruto.categoria ?? null;

  return {
    id,
    nombre,
    codigoBarras: bruto.codigo_barras ?? bruto.codigo_barra ?? bruto.codigo ?? null,
    // En la BD: 'inventario' es la categoría principal (ej: Ropa Colombiana, Calzados Brasileros)
    // y 'categoria' es la subcategoría (ej: Conjuntos, Jeans, Blusas)
    inventario: inventarioNombre,
    inventarioSlug: crearSlug(inventarioNombre),
    categoria: inventarioNombre,
    categoriaSlug: crearSlug(inventarioNombre),
    subcategoria: subcategoriaNombre,
    subcategoriaSlug: subcategoriaNombre ? crearSlug(subcategoriaNombre) : '',
    descripcion: bruto.descripcion ?? '',
    imagen: bruto.foto_principal || null,
    foto: bruto.foto_principal || null, // fallback para compatibilidad con TarjetaProducto
    precio: aNumero(bruto.precio_venta_base ?? bruto.precio ?? bruto.precioVenta),
    precioVenta: aNumero(bruto.precio_venta_base ?? bruto.precio ?? bruto.precioVenta),
    precioAlquiler: aNumero(bruto.precio_alquiler_base ?? bruto.precioAlquiler),
    permiteAlquiler: Boolean(bruto.permite_alquiler),
    piezaUnica: bruto.tipo_manejo === 'pieza_unica',
    disponible: bruto.disponible !== undefined ? Boolean(bruto.disponible) : true,
    esNuevo: Boolean(bruto.es_nuevo ?? bruto.is_new ?? false),
    href: id != null ? `/producto/${id}` : '#',
  };
}

export function normalizarProductos(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.map(normalizarProducto).filter(Boolean);
}

export function normalizarProductoDetalle(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;

  const base = normalizarProducto(bruto);
  if (!base) return null;

  const fotosRaw = Array.isArray(bruto.fotos) ? bruto.fotos : [];
  const fotos = fotosRaw.map((f) => ({
    url: f.url ?? f.ruta ?? f.foto ?? f.archivo ?? '',
    esPrincipal: Boolean(f.es_principal ?? f.esPrincipal ?? false),
    orden: aNumero(f.orden) ?? 0,
  }));

  const opcionesRaw = Array.isArray(bruto.opciones) ? bruto.opciones : [];
  const opciones = opcionesRaw.map((o) => {
    const optPermiteAlquiler = o.permite_alquiler !== undefined ? Boolean(o.permite_alquiler) : Boolean(bruto.permite_alquiler);
    const optPrecioAlquiler = optPermiteAlquiler ? aNumero(o.precio_alquiler ?? o.precio_alquiler_base ?? bruto.precio_alquiler_base) : null;
    return {
      tipo: o.tipo ?? '',
      idPieza: o.id_pieza ?? o.idPieza ?? null,
      idVariante: o.id_variante ?? o.idVariante ?? null,
      codigoBarra: o.codigo_barra ?? o.codigoBarra ?? o.codigo_barras ?? null,
      talla: o.talla ?? '',
      tipoTalla: o.tipo_talla ?? o.tipoTalla ?? '',
      color: o.color ?? null,
      codigoHex: o.codigo_hex ?? o.codigoHex ?? null,
      disponible: o.disponible !== undefined ? Boolean(o.disponible) : true,
      precioVenta: aNumero(o.precio_venta ?? o.precio_venta_base ?? bruto.precio_venta_base),
      precioAlquiler: optPrecioAlquiler,
      permiteAlquiler: optPermiteAlquiler,
    };
  });

  const tipoTalla = opciones.length > 0 ? opciones[0].tipoTalla : 'Talla';

  return {
    ...base,
    fotos,
    opciones,
    tipoTalla,
  };
}

