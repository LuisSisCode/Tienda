import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import DressPlaceholder from '@/web/components/ui/DressPlaceholder';

/**
 * Galería de Fotos del Producto (Estilo Editorial con Indicador de Rayas Limpias):
 * - Desplazamiento por arrastre con mouse (Drag-to-Scroll) y rueda en Desktop.
 * - Swipe nativo táctil en Mobile.
 * - Si hay 1 sola imagen: Se renderiza centrada a ancho completo (w-full) sin franjas vacías.
 * - Si hay 2+ imágenes: 2 fotos por vista en desktop (50%/50%) y 1 en mobile con scroll snap.
 * - Indicador elegante de RAYAS ("- - - -") superpuesto directamente sobre la foto.
 */
export default function GaleriaProducto({
  fotos = [],
  nombre = '',
  tieneAlquiler = false,
  precioVenta = null,
  precioOriginal = null,
}) {
  const navigate = useNavigate();
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const sliderRef = useRef(null);
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);

  // Porcentaje de descuento si aplica
  const porcentajeDescuento =
    precioOriginal && precioVenta && Number(precioOriginal) > Number(precioVenta)
      ? Math.round(((Number(precioOriginal) - Number(precioVenta)) / Number(precioOriginal)) * 100)
      : null;

  const totalFotos = fotos.length;

  const alHacerScroll = () => {
    const el = sliderRef.current;
    if (!el || el.clientWidth === 0) return;
    const itemWidth = el.firstElementChild?.clientWidth || el.clientWidth;
    const indice = Math.round(el.scrollLeft / itemWidth);
    setIndiceActivo(Math.min(totalFotos - 1, Math.max(0, indice)));
  };

  const irAFoto = (idx) => {
    const el = sliderRef.current;
    if (!el) return;
    const itemWidth = el.firstElementChild?.clientWidth || el.clientWidth;
    el.scrollTo({ left: idx * itemWidth, behavior: 'smooth' });
  };

  // Manejo de Arrastre con Mouse en Desktop (Drag-to-scroll)
  const handleMouseDown = (e) => {
    const el = sliderRef.current;
    if (!el) return;
    isMouseDownRef.current = true;
    setIsDragging(true);
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftStartRef.current = el.scrollLeft;
  };

  const handleMouseLeave = () => {
    isMouseDownRef.current = false;
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    isMouseDownRef.current = false;
    setIsDragging(false);
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current) return;
    const el = sliderRef.current;
    if (!el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const dist = (x - startXRef.current) * 1.5;
    el.scrollLeft = scrollLeftStartRef.current - dist;
  };

  // Convertir Rueda del Mouse vertical a scroll horizontal
  const handleWheel = (e) => {
    const el = sliderRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY * 0.8;
    }
  };

  if (totalFotos === 0) {
    return (
      <div className="relative aspect-[3/4] w-full max-w-[560px] mx-auto overflow-hidden bg-surface-alt rounded-none border border-cobre/15 shadow-2xs">
        <DressPlaceholder iconSize={70} className="h-full w-full text-muted" />
        {porcentajeDescuento && (
          <div className="absolute top-3 right-3 z-20">
            <span className="bg-red-600 text-white text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-xs shadow-md">
              -{porcentajeDescuento}%
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-surface-alt group/galeria select-none rounded-none border border-cobre/15 shadow-2xs ${
        totalFotos === 1 ? 'max-w-[560px] mx-auto' : ''
      }`}
    >
      {/* Botón Volver Atrás en Mobile */}
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Volver atrás"
        className="md:hidden absolute top-3 left-3 z-30 h-9 w-9 flex items-center justify-center rounded-full bg-white/90 text-charcoal shadow-md border border-white/40 cursor-pointer active:scale-95"
      >
        <ArrowLeft size={18} strokeWidth={2.5} />
      </button>

      {/* Badge de Descuento (Esquina Superior Derecha) */}
      {porcentajeDescuento && (
        <div className="absolute top-3 right-3 z-30 pointer-events-none">
          <span className="bg-red-600 text-white text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-xs shadow-md">
            -{porcentajeDescuento}%
          </span>
        </div>
      )}

      {/* Slider Swipe Horizontal Nativo + Arrastre Mouse (Drag) + Rueda */}
      <div
        ref={sliderRef}
        onScroll={alHacerScroll}
        onMouseDown={handleMouseDown}
        onMouseLeave={handleMouseLeave}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
        onWheel={handleWheel}
        className={`flex w-full ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${
          totalFotos === 1
            ? 'justify-center'
            : 'gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
        }`}
      >
        {fotos.map((foto, idx) => (
          <div
            key={idx}
            onClick={() => {
              if (!isDragging) irAFoto(idx);
            }}
            className={`${
              totalFotos === 1
                ? 'w-full shrink-0 aspect-[4/5] md:aspect-[3/4] relative overflow-hidden bg-white/90 p-4 sm:p-6 flex items-center justify-center'
                : 'w-full md:w-[calc(50%-4px)] shrink-0 flex-none snap-start aspect-[4/5] md:aspect-[3/4] relative overflow-hidden bg-white/90 p-4 sm:p-6 flex items-center justify-center'
            }`}
          >
            {foto?.url ? (
              <img
                src={foto.url}
                alt={`${nombre} - Vista ${idx + 1}`}
                draggable={false}
                className="w-full h-full object-contain object-center block pointer-events-none"
              />
            ) : (
              <DressPlaceholder iconSize={70} className="h-full w-full text-muted" />
            )}
          </div>
        ))}
      </div>

      {/* Indicador Elegante de RAYAS ("- - - -") superpuesto directamente sobre la foto */}
      {totalFotos > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 drop-shadow-md">
          {fotos.map((_, idx) => {
            const esActivo = idx === indiceActivo;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => irAFoto(idx)}
                aria-label={`Ver foto ${idx + 1}`}
                className={`h-[2.5px] sm:h-[3px] rounded-full transition-all duration-300 cursor-pointer ${
                  esActivo
                    ? 'w-7 sm:w-8 bg-black shadow-xs'
                    : 'w-5 sm:w-6 bg-white/80 hover:bg-white'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
