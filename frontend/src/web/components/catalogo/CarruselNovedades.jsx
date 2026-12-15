import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import TarjetaProducto from './TarjetaProducto';

/**
 * Componente Carrusel de Novedades (Automático e Infinito):
 * - Movimiento automático cada 3.5 segundos.
 * - Bucle infinito (al llegar al final vuelve al inicio y viceversa).
 * - Pausa automática al pasar el mouse (hover) o al tocar en celular.
 * - Carrusel horizontal deslicable con CSS Snap en Celular y Escritorio.
 */
export default function CarruselNovedades({ productos = [], variante = 'default', limite = 12 }) {
  const sliderRef = useRef(null);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [puedeIrIzquierda, setPuedeIrIzquierda] = useState(true);
  const [puedeIrDerecha, setPuedeIrDerecha] = useState(true);
  const [estaPausado, setEstaPausado] = useState(false);

  const listado = Array.isArray(productos) ? productos : (Array.isArray(productos?.data) ? productos.data : []);
  const productosAMostrar = listado.slice(0, limite);
  const totalPaginas = Math.max(1, Math.ceil(productosAMostrar.length / 4));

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
  }, [productosAMostrar.length, totalPaginas]);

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
  }, [verificarScroll, productos]);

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

  // Autoplay continuo cada 3.5 segundos (se pausa si el usuario hace hover o toque)
  useEffect(() => {
    if (estaPausado || productosAMostrar.length <= 1) return;

    const intervalo = setInterval(() => {
      avanzar();
    }, 3500);

    return () => clearInterval(intervalo);
  }, [estaPausado, productosAMostrar.length, avanzar]);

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

  if (productosAMostrar.length === 0) return null;

  return (
    <div
      onMouseEnter={() => setEstaPausado(true)}
      onMouseLeave={() => setEstaPausado(false)}
      onTouchStart={() => setEstaPausado(true)}
      onTouchEnd={() => setEstaPausado(false)}
      className="relative group/carrusel w-full"
    >
      {/* Flecha Anterior (Izquierda) */}
      {puedeIrIzquierda && (
        <button
          type="button"
          onClick={() => desplazar('izquierda')}
          aria-label="Anterior producto"
          className="absolute left-1 sm:-left-4 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-surface/90 text-charcoal shadow-lg backdrop-blur-sm border border-cobre/20 transition-all duration-300 hover:bg-brand hover:text-white hover:scale-110 active:scale-95 cursor-pointer opacity-90 sm:opacity-0 sm:group-hover/carrusel:opacity-100"
        >
          <ChevronLeft size={24} />
        </button>
      )}

      {/* Contenedor del Carrusel */}
      <div
        ref={sliderRef}
        className="flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {productosAMostrar.map((producto) => (
          <div
            key={producto.id}
            className="w-[72vw] sm:w-[calc(33.333%-14px)] lg:w-[calc(25%-15px)] shrink-0 snap-start flex-none"
          >
            <TarjetaProducto producto={producto} variante={variante} />
          </div>
        ))}
      </div>

      {/* Flecha Siguiente (Derecha) */}
      {puedeIrDerecha && (
        <button
          type="button"
          onClick={() => desplazar('derecha')}
          aria-label="Siguiente producto"
          className="absolute right-1 sm:-right-4 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-surface/90 text-charcoal shadow-lg backdrop-blur-sm border border-cobre/20 transition-all duration-300 hover:bg-brand hover:text-white hover:scale-110 active:scale-95 cursor-pointer opacity-90 sm:opacity-0 sm:group-hover/carrusel:opacity-100"
        >
          <ChevronRight size={24} />
        </button>
      )}

      {/* Puntos de Paginación */}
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
  );
}
