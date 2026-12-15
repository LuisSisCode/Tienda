import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import SafeImage from '@/web/components/ui/SafeImage';

import heroIzquierda from '@/assets/hero/hero-izquierda.jpg';
import heroDerecha from '@/assets/hero/hero-derecha.jpg';

/**
 * Sección "Colección" - Lookbook / Editorial de Moda:
 * - Muestra prendas exclusivas de "Ropa colombiana y brasilera".
 * - Botón "VER COLECCIÓN": Redirige al catálogo de Ropa Colombiana y Brasilera (/catalogo?cat=...).
 * - Clic en las imágenes: Redirige directamente al detalle de la prenda (/producto/:id).
 */
export default function SeccionColeccion({
  productos = [],
  categorias = [],
  id = 'seccion-coleccion',
}) {
  // Buscar categoría de Ropa Colombiana y Brasilera
  const catRopa = useMemo(() => {
    const lista = Array.isArray(categorias) ? categorias : (Array.isArray(categorias?.data) ? categorias.data : []);
    return lista.find((c) => {
      const nom = (c.nombre || '').toLowerCase();
      const slug = (c.slug || '').toLowerCase();
      return (
        nom.includes('ropa') ||
        nom.includes('colombiana') ||
        nom.includes('brasilera') ||
        slug.includes('ropa') ||
        slug.includes('colombiana') ||
        slug.includes('brasilera')
      );
    });
  }, [categorias]);

  const slugRopa = catRopa?.slug || 'ropa-colombiana-y-brasilera';
  const urlColeccion = `/catalogo?cat=${encodeURIComponent(slugRopa)}`;

  // Filtrar productos pertenecientes a Ropa Colombiana / Brasilera
  const productosRopa = useMemo(() => {
    if (!Array.isArray(productos) || productos.length === 0) return [];

    const deRopa = productos.filter((p) => {
      const cat = (p.categoria || p.categoriaSlug || '').toLowerCase();
      const sub = (p.subcategoria || p.subcategoriaSlug || '').toLowerCase();
      const nom = (p.nombre || '').toLowerCase();

      return (
        cat.includes('ropa') ||
        cat.includes('colombian') ||
        cat.includes('brasil') ||
        sub.includes('ropa') ||
        sub.includes('colombian') ||
        sub.includes('brasil') ||
        nom.includes('colombian') ||
        nom.includes('brasil')
      );
    });

    return deRopa.length > 0 ? deRopa : productos;
  }, [productos]);

  const prodPrincipal = productosRopa[0] || null;
  const prodSecundario = productosRopa[1] || productosRopa[0] || null;

  const prodPrincipalId = prodPrincipal?.id ?? prodPrincipal?.id_producto;
  const prodSecundarioId = prodSecundario?.id ?? prodSecundario?.id_producto;

  const urlPrincipal = prodPrincipalId ? `/producto/${prodPrincipalId}` : urlColeccion;
  const urlSecundaria = prodSecundarioId ? `/producto/${prodSecundarioId}` : urlColeccion;

  const fotoPrincipal = prodPrincipal?.foto || prodPrincipal?.imagen || heroDerecha;
  const fotoSecundaria = prodSecundario?.foto || prodSecundario?.imagen || heroIzquierda;

  return (
    <section
      id={id}
      aria-label="Colección destacada de Ropa Colombiana y Brasilera"
      className="w-full bg-surface py-14 sm:py-18 lg:py-24 font-sans scroll-mt-16 border-t border-cobre/15 overflow-hidden"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Bloque Izquierdo: Contenido Editorial */}
          <div className="lg:col-span-5 flex flex-col justify-center items-start space-y-5 sm:space-y-6">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-strong">
              Edición Especial
            </span>

            <h2
              className="text-charcoal text-3xl sm:text-4xl lg:text-5xl font-bold font-serif tracking-tight leading-tight uppercase"
              style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
            >
              Descubre nuestra colección
            </h2>

            <p className="text-muted-strong text-sm sm:text-base leading-relaxed max-w-md">
              Encuentra prendas pensadas para resaltar tu estilo en cada ocasión.
            </p>

            <div className="pt-3 w-full sm:w-auto">
              <Link
                to={urlColeccion}
                className="inline-block w-full sm:w-auto text-center border border-charcoal text-charcoal hover:bg-charcoal hover:text-surface py-3.5 px-8 text-xs sm:text-sm font-bold uppercase tracking-wider transition-all duration-300 shadow-xs hover:shadow-md cursor-pointer select-none active:scale-95"
              >
                VER COLECCIÓN
              </Link>
            </div>
          </div>

          {/* Bloque Derecho: Collage Editorial Asimétrico de Imágenes */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center">
            {/* Imagen Principal Grande (3/4) */}
            <Link
              to={urlColeccion}
              onClick={() => {
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
                  sessionStorage.setItem('gianna_inicio_scroll_section', id);
                }
              }}
              aria-label={`Ver colección ${catRopa?.nombre || 'Ropa Colombiana y Brasilera'} - Foto Principal`}
              className="sm:col-span-7 group relative aspect-[3/4] overflow-hidden bg-neutral-100 border border-cobre/10 block cursor-pointer rounded-sm shadow-2xs hover:shadow-md transition-shadow duration-300"
            >
              <SafeImage
                src={fotoPrincipal}
                fallbackSrc={heroDerecha}
                alt={prodPrincipal?.nombre || "Colección Ropa Colombiana y Brasilera"}
                fit="cover"
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 35vw"
                className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
              />
            </Link>

            {/* Imagen Secundaria Compuesta (4/5) */}
            <div className="sm:col-span-5 flex flex-col gap-4 sm:gap-6">
              <Link
                to={urlColeccion}
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
                    sessionStorage.setItem('gianna_inicio_scroll_section', id);
                  }
                }}
                aria-label={`Ver colección ${catRopa?.nombre || 'Ropa Colombiana y Brasilera'} - Foto Secundaria`}
                className="group relative aspect-[4/5] overflow-hidden bg-neutral-100 border border-cobre/10 block cursor-pointer rounded-sm shadow-2xs hover:shadow-md transition-shadow duration-300"
              >
                <SafeImage
                  src={fotoSecundaria}
                  fallbackSrc={heroIzquierda}
                  alt={prodSecundario?.nombre || "Detalle Ropa Colombiana y Brasilera"}
                  fit="cover"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 25vw"
                  className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
