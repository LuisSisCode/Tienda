import React, { useState, useEffect } from 'react';
import heroIzquierdaLocal from '@/assets/hero/hero-izquierda.jpg';
import heroDerechaLocal from '@/assets/hero/hero-derecha.jpg';
import { getHeroSlides } from '@/web/lib/api/contenido';

/**
 * Hero de la InicioPage - Banner dividido en 2 imágenes ("Chienne" Layout style):
 * - Consume imágenes dinámicas desde el backend (administrables por la clienta).
 * - Fallback automático a las imágenes HD locales si la API está cargando o vacía.
 * - Mantiene 100% el diseño visual, tipografías script/serif y contrastes.
 */
export default function Hero() {
  const [slides, setSlides] = useState(() => {
    try {
      const cached = localStorage.getItem('gianna_hero_slides_cache');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [activeMobileIndex, setActiveMobileIndex] = useState(0);
  const touchStartX = React.useRef(null);

  useEffect(() => {
    getHeroSlides()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setSlides(data);
          try {
            localStorage.setItem('gianna_hero_slides_cache', JSON.stringify(data));
          } catch (_) {}
        }
      })
      .catch((err) => {
        console.error('Error cargando slides del hero:', err);
      });
  }, []);

  // Alternancia suave automática en móviles cada 5 segundos
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveMobileIndex((prev) => (prev === 0 ? 1 : 0));
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const slideIzquierda = slides.find((s) => s.posicion === 'izquierda' || s.orden === 1);
  const slideDerecha = slides.find((s) => s.posicion === 'derecha' || s.orden === 2);

  const imgIzquierda = slideIzquierda?.imagen || heroIzquierdaLocal;
  const imgDerecha = slideDerecha?.imagen || heroDerechaLocal;

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      // Deslizar izquierda -> siguiente, derecha -> anterior
      setActiveMobileIndex((prev) => (prev === 0 ? 1 : 0));
    }
    touchStartX.current = null;
  };

  const handleVerCatalogo = (e) => {
    e.preventDefault();
    const elemento = document.getElementById('seccion-categorias');
    if (elemento) {
      elemento.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.location.hash = 'seccion-categorias';
    }
  };

  return (
    <section
      id="hero"
      aria-label="Banner Gianna Moda"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full h-[80vh] sm:h-[88vh] lg:h-[92vh] xl:h-[94vh] min-h-[520px] lg:min-h-[680px] max-h-[1050px] overflow-hidden m-0 p-0 bg-black select-none"
    >
      {/* ─── 1. Vista Móvil (< md): Carrusel Completo adaptativo (la prenda se ve al 100% sin recortes) ─── */}
      <div className="relative w-full h-full md:hidden">
        {/* Prenda 1: Izquierda (Corsé / Fajas / Ropa Brasilera) */}
        <div
          className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
            activeMobileIndex === 0 ? 'opacity-100 z-1' : 'opacity-0 z-0 pointer-events-none'
          }`}
        >
          <img
            src={imgIzquierda}
            alt="Gianna Moda - Ropa Brasilera y Fajas"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-top block m-0 p-0"
          />
        </div>

        {/* Prenda 2: Derecha (Vestidos Exclusivos) */}
        <div
          className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
            activeMobileIndex === 1 ? 'opacity-100 z-1' : 'opacity-0 z-0 pointer-events-none'
          }`}
        >
          <img
            src={imgDerecha}
            alt="Gianna Moda - Vestidos y Moda Exclusiva"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-top block m-0 p-0"
          />
        </div>

        {/* Indicadores sutiles de cambio de prenda en móvil */}
        <div className="absolute bottom-5 left-0 right-0 z-30 flex items-center justify-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setActiveMobileIndex(0)}
            aria-label="Ver primer look"
            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
              activeMobileIndex === 0 ? 'w-6 bg-white shadow-md' : 'w-2 bg-white/40'
            }`}
          />
          <button
            type="button"
            onClick={() => setActiveMobileIndex(1)}
            aria-label="Ver segundo look"
            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
              activeMobileIndex === 1 ? 'w-6 bg-white shadow-md' : 'w-2 bg-white/40'
            }`}
          />
        </div>
      </div>

      {/* ─── 2. Vista Desktop / Tablet (>= md): Grid dividido de 2 columnas (50% / 50%) ─── */}
      <div className="hidden md:grid md:grid-cols-2 w-full h-full m-0 p-0 gap-0">
        {/* Columna Izquierda */}
        <div className="relative w-full h-full overflow-hidden bg-neutral-900">
          <img
            src={imgIzquierda}
            alt="Gianna Moda - Moda y Estilo"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-[center_top] block m-0 p-0"
          />
        </div>

        {/* Columna Derecha */}
        <div className="relative w-full h-full overflow-hidden bg-neutral-900">
          <img
            src={imgDerecha}
            alt="Gianna Moda - Vestidos y Moda Exclusiva"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-[center_top] block m-0 p-0"
          />
        </div>
      </div>

      {/* Radial overlay sutil en el centro para contraste del texto sin oscurecer las modelos */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.15) 55%, transparent 80%)',
        }}
      />

      {/* Bloque de Texto Superpuesto Centrado */}
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
        <div className="flex flex-col items-center justify-center max-w-4xl mx-auto">
          {/* 1. "GIANNA" - Protagonista */}
          <span
            className="text-white text-6xl sm:text-7xl md:text-[80px] lg:text-[100px] font-medium uppercase tracking-[0.08em] leading-none drop-shadow-md"
            style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
          >
            GIANNA
          </span>

          {/* 2. "MODA" - Subtexto del logo */}
          <h1
            className="text-white/85 text-[18px] sm:text-[22px] md:text-[26px] lg:text-[30px] font-normal uppercase leading-none tracking-[0.25em] drop-shadow-md mt-1 sm:mt-2"
            style={{ fontFamily: 'var(--font-sans, "Outfit", sans-serif)' }}
          >
            MODA
          </h1>

          {/* 3. Subtítulo */}
          <p
            className="text-white/85 text-[12px] sm:text-[14px] md:text-[16px] lg:text-[17px] font-medium uppercase tracking-[0.15em] drop-shadow-sm mt-4 sm:mt-5"
            style={{ fontFamily: 'var(--font-sans, "Outfit", sans-serif)' }}
          >
            ROPA BRASILERA Y FAJAS COLOMBIANAS
          </p>

          {/* 4. Botón: "VER CATÁLOGO" */}
          <div className="mt-6 sm:mt-8 pointer-events-auto">
            <button
              type="button"
              onClick={handleVerCatalogo}
              className="bg-transparent text-white border-[1.5px] border-white/90 hover:bg-white/15 hover:border-white active:scale-95 px-8 py-3.5 sm:px-10 sm:py-3.5 rounded-[4px] font-medium tracking-[0.05em] text-xs sm:text-sm uppercase shadow-lg transition-all duration-300 cursor-pointer"
              style={{ fontFamily: 'var(--font-sans, "Outfit", sans-serif)' }}
            >
              VER CATÁLOGO
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
