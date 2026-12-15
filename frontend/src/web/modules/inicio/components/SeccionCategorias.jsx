import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import SafeImage from '@/web/components/ui/SafeImage';
import { cn } from '@/web/lib/cn';

/**
 * Sección "Categorías" con diseño editorial exacto (Estilo Referencia):
 * - Izquierda: Título en tipografía vino, descripción, y botón contorneado al pie.
 * - Derecha: Tarjetas de categorías con texto blanco centrado sobre la imagen.
 * - Navegación: Botones circulares al pie derecho.
 */
export default function SeccionCategorias({
  categorias = [],
  id = 'seccion-categorias',
}) {
  const navigate = useNavigate();
  const sliderRef = useRef(null);
  const [mostrarIzquierda, setMostrarIzquierda] = useState(false);
  const [mostrarDerecha, setMostrarDerecha] = useState(true);

  const verificarScroll = useCallback(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    const inicio = slider.scrollLeft <= 15;
    const final = slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 15;

    setMostrarIzquierda(!inicio);
    setMostrarDerecha(!final);
  }, []);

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
  }, [verificarScroll, categorias]);

  const scrollByLeft = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: -300, behavior: 'smooth' });
    }
  };

  const scrollByRight = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: 300, behavior: 'smooth' });
    }
  };

  const alSeleccionarCategoria = (slug) => {
    navigate(`/catalogo?cat=${encodeURIComponent(slug)}`);
  };

  if (!categorias || categorias.length === 0) return null;

  return (
    <section
      id={id}
      aria-label="Categorías de la tienda"
      className="w-full bg-surface py-12 sm:py-16 lg:py-20 font-sans scroll-mt-20 border-t border-cobre/10"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        <div className="flex flex-col lg:flex-row gap-8 lg:gap-10 items-stretch">
          {/* Columna Izquierda: Ajustada exactamente al ancho de la referencia */}
          <div className="w-full lg:w-[240px] xl:w-[270px] shrink-0 flex flex-col justify-between">
            <div>
              <h2 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-brand mb-4 leading-none">
                Categorías
              </h2>
              <p className="text-xs sm:text-sm text-muted leading-relaxed font-sans mb-6">
                Cada prenda fue creada para resaltar tu individualidad. Elegí lo que más vaya con tu estilo y estado de ánimo.
              </p>
            </div>

            <Link
              to="/catalogo"
              className="inline-block border border-brand/60 text-brand hover:bg-brand hover:text-white px-5 py-2 text-xs font-medium uppercase tracking-wider transition-all duration-200 w-full sm:w-fit text-center"
            >
              Ver todo
            </Link>
          </div>

          {/* Columna Derecha: Tarjetas + Controles */}
          <div className="flex-1 min-w-0 flex flex-col justify-between">
            {/* Carrusel de Tarjetas */}
            <div
              ref={sliderRef}
              className="flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              {categorias.map((cat) => (
                <div
                  key={cat.id || cat.slug}
                  onClick={() => alSeleccionarCategoria(cat.slug)}
                  className="w-[200px] min-[420px]:w-[230px] sm:w-[260px] lg:w-[275px] shrink-0 flex-none group cursor-pointer relative aspect-[4/5] bg-neutral-900 overflow-hidden shadow-xs hover:shadow-md transition-all duration-300"
                >
                  {/* Imagen de fondo */}
                  <SafeImage
                    src={cat.foto}
                    alt={cat.nombre}
                    fill
                    fit="cover"
                    sizes="(max-width: 640px) 70vw, (max-width: 1024px) 40vw, 25vw"
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Overlay oscuro y texto centrado blanco sobre la imagen */}
                  <div className="absolute inset-0 bg-black/35 group-hover:opacity-0 transition-opacity duration-500 ease-out flex items-center justify-center p-4 pointer-events-none">
                    <span className="text-white font-sans text-base sm:text-lg font-medium tracking-wide text-center drop-shadow-sm group-hover:opacity-0 transition-opacity duration-300">
                      {cat.nombre}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Controles de navegación (< >) abajo a la derecha */}
            <div className="flex items-center justify-end gap-2.5 mt-4 pr-1">
              <button
                type="button"
                onClick={scrollByLeft}
                disabled={!mostrarIzquierda}
                aria-label="Categorías anteriores"
                className={cn(
                  "h-8 w-8 rounded-full border flex items-center justify-center transition-all cursor-pointer",
                  mostrarIzquierda
                    ? "border-brand/60 text-brand hover:bg-brand hover:text-white"
                    : "border-gray-300 text-gray-300 cursor-not-allowed opacity-40"
                )}
              >
                <ChevronLeft size={16} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={scrollByRight}
                disabled={!mostrarDerecha}
                aria-label="Más categorías"
                className={cn(
                  "h-8 w-8 rounded-full border flex items-center justify-center transition-all cursor-pointer",
                  mostrarDerecha
                    ? "border-brand/60 text-brand hover:bg-brand hover:text-white"
                    : "border-gray-300 text-gray-300 cursor-not-allowed opacity-40"
                )}
              >
                <ChevronRight size={16} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
