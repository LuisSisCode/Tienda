import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import SafeImage from '@/web/components/ui/SafeImage';

import heroIzquierda from '@/assets/hero/hero-izquierda.jpg';
import heroDerecha from '@/assets/hero/hero-derecha.jpg';

/**
 * Sección "CATEGORÍAS":
 * - Celular (< 640px): Grilla vertical de 2 columnas.
 * - Escritorio (>= 640px): Carrusel deslicable horizontal con paginación centrada.
 */
export default function SeccionCategorias({
  categorias = [],
  productos = [],
  id = 'seccion-categorias',
}) {
  const navigate = useNavigate();
  const sliderRef = useRef(null);
  const [indiceActivo, setIndiceActivo] = useState(0);

  const scrollByLeft = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: -360, behavior: 'smooth' });
    }
  };

  const scrollByRight = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: 360, behavior: 'smooth' });
    }
  };

  const obtenerFotoCategoria = (cat) => {
    if (cat.foto) return cat.foto;

    const listadoProds = Array.isArray(productos)
      ? productos
      : (Array.isArray(productos?.data) ? productos.data : []);

    const catNombre = (cat.nombre || '').toLowerCase();
    const catSlug = (cat.slug || '').toLowerCase();

    const prodCoincidente = listadoProds.find((p) => {
      if (!p) return false;
      const pInv = (p.inventario || '').toLowerCase();
      const pCat = (p.categoria || '').toLowerCase();
      const pSlug = (p.categoriaSlug || '').toLowerCase();
      const pCatId = p.categoriaId || p.id_inventario;

      return (
        (pCatId && pCatId === cat.id) ||
        (pInv && catNombre && pInv === catNombre) ||
        (pCat && catNombre && pCat === catNombre) ||
        (pSlug && catSlug && pSlug === catSlug)
      );
    });

    if (prodCoincidente?.foto_principal || prodCoincidente?.foto || prodCoincidente?.imagen) {
      return prodCoincidente.foto_principal || prodCoincidente.foto || prodCoincidente.imagen;
    }

    if (catSlug.includes('vestido') || catNombre.includes('vestido')) return heroDerecha;
    if (catSlug.includes('faja') || catNombre.includes('faja')) return heroIzquierda;

    return heroIzquierda;
  };

  const alHacerClicCategoria = (cat) => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
      sessionStorage.setItem('gianna_inicio_scroll_section', id);
    }
    const parametro = cat.slug || cat.id || cat.nombre;
    if (parametro) {
      navigate(`/catalogo?cat=${encodeURIComponent(parametro)}`);
    } else {
      navigate('/catalogo');
    }
  };

  const listadoCategorias = Array.isArray(categorias)
    ? categorias
    : (Array.isArray(categorias?.data) ? categorias.data : []);

  // Ordenar priorizando primero las categorías que tienen foto propia o de producto cargada
  const categoriasMostrar = React.useMemo(() => {
    const baseList = listadoCategorias.length > 0
      ? listadoCategorias
      : [
        { id: 'ropa', nombre: 'Ropa colombiana y brasilera', slug: 'ropa-colombiana', foto: heroIzquierda },
        { id: 'vestidos', nombre: 'Vestidos de Gala', slug: 'vestidos-de-gala', foto: heroDerecha },
        { id: 'lenceria', nombre: 'Lencería & Brasiers', slug: 'lenceria', foto: null },
      ];

    return [...baseList].sort((a, b) => {
      const aTieneFoto = Boolean(a.foto);
      const bTieneFoto = Boolean(b.foto);
      if (aTieneFoto && !bTieneFoto) return -1;
      if (!aTieneFoto && bTieneFoto) return 1;
      return (a.nombre || '').localeCompare(b.nombre || '');
    });
  }, [listadoCategorias]);

  const totalGrupos = Math.max(1, Math.ceil(categoriasMostrar.length / 4));

  const verificarScroll = useCallback(() => {
    const slider = sliderRef.current;
    if (!slider) return;
    const totalDesplazable = slider.scrollWidth - slider.clientWidth;
    if (totalDesplazable > 0) {
      const porcentaje = slider.scrollLeft / totalDesplazable;
      setIndiceActivo(Math.min(totalGrupos - 1, Math.round(porcentaje * (totalGrupos - 1))));
    }
  }, [categoriasMostrar.length, totalGrupos]);

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;
    verificarScroll();
    slider.addEventListener('scroll', verificarScroll, { passive: true });
    return () => slider.removeEventListener('scroll', verificarScroll);
  }, [verificarScroll, categorias]);

  return (
    <section
      id={id}
      aria-label="Categorías de la tienda"
      className="w-full bg-surface py-10 sm:py-14 font-sans scroll-mt-16 border-t border-cobre/15"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        {/* Encabezado: CATEGORÍAS */}
        <div className="mb-6 sm:mb-8 flex items-end justify-between border-b border-cobre/15 pb-4">
          <h3
            className="text-charcoal text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-wider"
            style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
          >
            CATALOGOS
          </h3>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={scrollByLeft}
                aria-label="Categorías anteriores"
                className="w-8 h-8 rounded-full border border-charcoal/30 flex items-center justify-center text-charcoal hover:bg-charcoal hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={scrollByRight}
                aria-label="Siguientes categorías"
                className="w-8 h-8 rounded-full border border-charcoal/30 flex items-center justify-center text-charcoal hover:bg-charcoal hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <Link
              to="/catalogo"
              className="border border-charcoal/40 text-charcoal hover:bg-charcoal hover:text-surface px-4 sm:px-6 py-1.5 sm:py-2 text-xs sm:text-sm font-medium uppercase tracking-wider transition-all duration-200"
            >
              Ver todo
            </Link>
          </div>
        </div>

        {/* ── 1. VISTA CELULAR (< 640px): Grid de 2 Columnas ───────────────────────── */}
        <div className="grid grid-cols-1 gap-3.5 sm:hidden">
          {categoriasMostrar.map((cat) => {
            const fotoVisual = obtenerFotoCategoria(cat);

            return (
              <div
                key={cat.id || cat.slug || cat.nombre}
                onClick={() => alHacerClicCategoria(cat)}
                className="group relative aspect-[3/4] w-full overflow-hidden bg-neutral-100 cursor-pointer select-none"
              >
                <SafeImage
                  src={fotoVisual}
                  alt={`Categoría ${cat.nombre}`}
                  fit="cover"
                  sizes="50vw"
                  className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                />

                <div className="absolute inset-0 bg-black/35 group-hover:opacity-0 transition-opacity duration-500 ease-out pointer-events-none" />

                <div className="absolute inset-0 flex items-center justify-center p-3 text-center z-10 group-hover:opacity-0 transition-opacity duration-300 ease-out pointer-events-none">
                  <h3
                    className="text-white font-serif text-sm font-bold uppercase tracking-wider drop-shadow-md"
                    style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
                  >
                    {cat.nombre}
                  </h3>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── 2. VISTA ESCRITORIO (>= 640px): Carrusel Horizontal ──────────────────── */}
        <div className="hidden sm:block w-full">
          <div
            ref={sliderRef}
            className="flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {categoriasMostrar.map((cat) => {
              const fotoVisual = obtenerFotoCategoria(cat);

              return (
                <div
                  key={cat.id || cat.slug || cat.nombre}
                  onClick={() => alHacerClicCategoria(cat)}
                  className="group relative aspect-[3/4] w-[calc(33.333%-14px)] lg:w-[calc(25%-15px)] shrink-0 flex-none overflow-hidden bg-neutral-100 cursor-pointer select-none"
                >
                  <SafeImage
                    src={fotoVisual}
                    alt={`Categoría ${cat.nombre}`}
                    fit="cover"
                    sizes="(max-width: 1024px) 33vw, 25vw"
                    className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                  />

                  <div className="absolute inset-0 bg-black/35 group-hover:opacity-0 transition-opacity duration-500 ease-out pointer-events-none" />

                  <div className="absolute inset-0 flex items-center justify-center p-4 text-center z-10 group-hover:opacity-0 transition-opacity duration-300 ease-out pointer-events-none">
                    <h3
                      className="text-white font-serif text-base lg:text-xl font-bold uppercase tracking-wider drop-shadow-md"
                      style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
                    >
                      {cat.nombre}
                    </h3>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Indicadores de Paginación centrados en Desktop */}
          {totalGrupos > 1 && (
            <div className="flex items-center justify-center gap-1.5 mt-6">
              {Array.from({ length: totalGrupos }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1 transition-all duration-300 rounded-full ${idx === indiceActivo
                    ? 'w-6 bg-black'
                    : 'w-2 bg-neutral-300'
                    }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}





