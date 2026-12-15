import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import SafeImage from '@/web/components/ui/SafeImage';

/**
 * Sección "FAJAS COLOMBIANAS":
 * - Carrusel horizontal automático e infinito para Celulares, Tablets y Laptops/Desktops.
 * - Pausa automática al pasar el mouse (hover) o al tocar en celular.
 * - Flechas laterales de navegación y puntos de paginación sincronizados.
 */
export default function SeccionFajas({
  coleccionFajas = null,
  productos = [],
  id = 'seccion-fajas',
}) {
  const sliderRef = useRef(null);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [puedeIrIzquierda, setPuedeIrIzquierda] = useState(true);
  const [puedeIrDerecha, setPuedeIrDerecha] = useState(true);
  const [estaPausado, setEstaPausado] = useState(false);

  if (coleccionFajas && coleccionFajas.activo === false) {
    return null;
  }

  const titulo = coleccionFajas?.titulo || 'FAJAS COLOMBIANAS';
  const subtitulo = coleccionFajas?.subtitulo || '';
  const slugCat = coleccionFajas?.categoria_slug || 'fajas';
  const urlDestino = `/catalogo?cat=${encodeURIComponent(slugCat)}`;

  // Productos dinámicos del catálogo pertenecientes a la categoría de Fajas
  const fajasDinamicas = useMemo(() => {
    const listado = Array.isArray(productos) ? productos : (Array.isArray(productos?.data) ? productos.data : []);
    return listado.filter((p) => {
      const cat = (p?.categoria || '').toLowerCase();
      const catSlug = (p?.categoriaSlug || '').toLowerCase();
      const subcat = (p?.subcategoria || '').toLowerCase();
      const nombre = (p?.nombre || '').toLowerCase();
      return (
        cat.includes('faja') ||
        catSlug.includes('faja') ||
        subcat.includes('faja') ||
        nombre.includes('faja')
      );
    });
  }, [productos]);

  const items = useMemo(() => {
    return fajasDinamicas.slice(0, 12).map((p) => ({
      url: p.imagen || p.foto,
      nombre: p.nombre,
      subtitulo: p.categoria || 'Fajas',
      id: p.id,
    }));
  }, [fajasDinamicas]);

  const totalPaginas = Math.max(1, Math.ceil(items.length / 4));

  const verificarScroll = useCallback(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    const { scrollLeft, scrollWidth, clientWidth } = slider;
    setPuedeIrIzquierda(true);
    setPuedeIrDerecha(true);

    const totalDesplazable = scrollWidth - clientWidth;
    if (totalDesplazable > 0) {
      const porcentaje = scrollLeft / totalDesplazable;
      setIndiceActivo(Math.min(totalPaginas - 1, Math.round(porcentaje * (totalPaginas - 1))));
    }
  }, [items.length, totalPaginas]);

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    verificarScroll();
    slider.addEventListener('scroll', verificarScroll, { passive: true });
    window.addEventListener('resize', verificarScroll, { passive: true });

    return () => {
      slider.removeEventListener('scroll', verificarScroll);
      window.removeEventListener('resize', verificarScroll);
    };
  }, [verificarScroll, items]);

  const avanzar = useCallback(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    const { scrollLeft, scrollWidth, clientWidth } = slider;
    const alFinal = scrollLeft + clientWidth >= scrollWidth - 15;

    if (alFinal) {
      slider.scrollTo({ left: 0, behavior: 'smooth' });
    } else {
      const anchoVisible = clientWidth;
      slider.scrollBy({ left: anchoVisible * 0.75, behavior: 'smooth' });
    }
  }, []);

  // Autoplay automático cada 3.5 segundos (se pausa en hover o toque)
  useEffect(() => {
    if (estaPausado || items.length <= 1) return;

    const intervalo = setInterval(() => {
      avanzar();
    }, 3500);

    return () => clearInterval(intervalo);
  }, [estaPausado, items.length, avanzar]);

  const desplazar = (direccion) => {
    const slider = sliderRef.current;
    if (!slider) return;
    const { scrollLeft, scrollWidth, clientWidth } = slider;
    const anchoVisible = clientWidth;

    if (direccion === 'derecha') {
      const alFinal = scrollLeft + clientWidth >= scrollWidth - 15;
      if (alFinal) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: anchoVisible * 0.8, behavior: 'smooth' });
      }
    } else {
      const alInicio = scrollLeft <= 10;
      if (alInicio) {
        slider.scrollTo({ left: scrollWidth, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: -anchoVisible * 0.8, behavior: 'smooth' });
      }
    }
  };

  const irAPagina = (index) => {
    const slider = sliderRef.current;
    if (!slider) return;
    const totalDesplazable = slider.scrollWidth - slider.clientWidth;
    if (totalPaginas > 1) {
      const destino = (index / (totalPaginas - 1)) * totalDesplazable;
      slider.scrollTo({ left: destino, behavior: 'smooth' });
    }
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      id={id}
      aria-label={titulo}
      className="w-full bg-surface py-10 sm:py-14 lg:py-16 font-sans scroll-mt-16 border-t border-cobre/15 overflow-hidden"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        {/* Encabezado: FAJAS COLOMBIANAS */}
        <div className="mb-6 sm:mb-8 border-b border-cobre/15 pb-4 flex items-end justify-between">
          <div>
            <h2
              className="text-charcoal text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-wider leading-tight"
              style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
            >
              {titulo}
            </h2>
            {subtitulo && (
              <p className="text-muted-strong text-xs sm:text-sm mt-1 max-w-xl">
                {subtitulo}
              </p>
            )}
          </div>

          <Link
            to={urlDestino}
            className="border border-charcoal/40 text-charcoal hover:bg-charcoal hover:text-surface px-4 sm:px-6 py-1.5 sm:py-2 text-xs sm:text-sm font-medium uppercase tracking-wider transition-all duration-200"
          >
            Ver todo
          </Link>
        </div>

        {/* Carrusel Automático e Infinito */}
        <div
          onMouseEnter={() => setEstaPausado(true)}
          onMouseLeave={() => setEstaPausado(false)}
          onTouchStart={() => setEstaPausado(true)}
          onTouchEnd={() => setEstaPausado(false)}
          className="relative group/carrusel-fajas w-full"
        >
          {/* Flecha Anterior (Izquierda) */}
          {puedeIrIzquierda && items.length > 1 && (
            <button
              type="button"
              onClick={() => desplazar('izquierda')}
              aria-label="Anterior faja"
              className="absolute left-1 sm:-left-4 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-surface/90 text-charcoal shadow-lg backdrop-blur-sm border border-cobre/20 transition-all duration-300 hover:bg-brand hover:text-white hover:scale-110 active:scale-95 cursor-pointer opacity-90 sm:opacity-0 sm:group-hover/carrusel-fajas:opacity-100"
            >
              <ChevronLeft size={24} />
            </button>
          )}

          {/* Contenedor del Carrusel */}
          <div
            ref={sliderRef}
            className="flex gap-4 sm:gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((item, idx) => (
              <div
                key={item.id || idx}
                className="w-[72vw] sm:w-[calc(50%-12px)] md:w-[calc(25%-18px)] shrink-0 snap-start flex-none"
              >
                <Link
                  to={item.id ? `/producto/${item.id}` : urlDestino}
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
                      sessionStorage.setItem('gianna_inicio_scroll_section', id);
                    }
                  }}
                  className="group/item flex flex-col transition-all duration-300 cursor-pointer"
                >
                  {/* Imagen vertical en proporción 2:3 */}
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-100 border border-cobre/15 rounded-md shadow-2xs group-hover/item:shadow-md transition-all duration-300">
                    <SafeImage
                      src={item.url}
                      alt={item.nombre || `${titulo} - Prenda ${idx + 1}`}
                      fit="cover"
                      className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover/item:scale-105"
                    />
                  </div>

                  {/* Nombre & Subtítulo */}
                  <div className="pt-2.5 flex flex-col">
                    {item.nombre && (
                      <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-muted-strong truncate group-hover/item:text-brand transition-colors">
                        {item.nombre}
                      </h3>
                    )}
                    {item.subtitulo && (
                      <p className="text-xs sm:text-sm text-charcoal font-medium truncate mt-0.5">
                        {item.subtitulo}
                      </p>
                    )}
                  </div>
                </Link>
              </div>
            ))}
          </div>

          {/* Flecha Siguiente (Derecha) */}
          {puedeIrDerecha && items.length > 1 && (
            <button
              type="button"
              onClick={() => desplazar('derecha')}
              aria-label="Siguiente faja"
              className="absolute right-1 sm:-right-4 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-surface/90 text-charcoal shadow-lg backdrop-blur-sm border border-cobre/20 transition-all duration-300 hover:bg-brand hover:text-white hover:scale-110 active:scale-95 cursor-pointer opacity-90 sm:opacity-0 sm:group-hover/carrusel-fajas:opacity-100"
            >
              <ChevronRight size={24} />
            </button>
          )}

          {/* Indicadores de Paginación */}
          {totalPaginas > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              {Array.from({ length: totalPaginas }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => irAPagina(idx)}
                  aria-label={`Ir a página ${idx + 1}`}
                  className={`h-1.5 transition-all duration-300 rounded-full cursor-pointer ${
                    idx === indiceActivo
                      ? 'w-7 bg-brand'
                      : 'w-2.5 bg-neutral-300 hover:bg-neutral-400'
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
