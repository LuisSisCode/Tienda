import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, Check, Plus } from 'lucide-react';
import { useCarrito } from '@/web/hooks/useCarrito';
import { cn } from '@/web/lib/cn';

/**
 * Botón interactivo de acción para agregar productos desde las tarjetas.
 * Soporta variantes: 'default', 'overlay' y 'circular'.
 */
export default function BotonAgregarTarjeta({ producto, className, variante = 'default' }) {
  const { agregar } = useCarrito();
  const [agregado, setAgregado] = useState(false);
  const [presionado, setPresionado] = useState(false);

  const tiempoDown = useRef(0);
  const timerPresionado = useRef(null);
  const timerAgregado = useRef(null);

  useEffect(() => {
    return () => {
      clearTimeout(timerPresionado.current);
      clearTimeout(timerAgregado.current);
    };
  }, []);

  if (!producto) return null;

  const alBajarPointer = () => {
    tiempoDown.current = Date.now();
    setPresionado(true);
  };

  const alLevantarPointer = () => {
    const duracion = Date.now() - tiempoDown.current;
    const tiempoRestante = Math.max(0, 180 - duracion);

    clearTimeout(timerPresionado.current);
    timerPresionado.current = setTimeout(() => {
      setPresionado(false);
    }, tiempoRestante);
  };

  const alCancelarPointer = () => {
    clearTimeout(timerPresionado.current);
    setPresionado(false);
  };

  const alAgregar = (evento) => {
    evento.preventDefault();
    evento.stopPropagation();

    agregar(producto);
    setAgregado(true);

    clearTimeout(timerAgregado.current);
    timerAgregado.current = setTimeout(() => setAgregado(false), 1500);
  };

  const esCircular = variante === 'circular';
  const esOverlay = variante === 'overlay';

  if (esCircular) {
    return (
      <button
        type="button"
        onClick={alAgregar}
        onPointerDown={alBajarPointer}
        onPointerUp={alLevantarPointer}
        onPointerLeave={alCancelarPointer}
        onPointerCancel={alCancelarPointer}
        aria-label={
          agregado
            ? `${producto.nombre} agregado al carrito`
            : `Agregar ${producto.nombre} al carrito`
        }
        style={{
          touchAction: 'manipulation',
          WebkitTapHighlightColor: 'transparent',
        }}
        className={cn(
          'flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/90 backdrop-blur-xs text-charcoal shadow-md border border-white/50 transition-all duration-200 cursor-pointer select-none',
          'hover:bg-brand hover:text-white hover:scale-110 active:scale-95',
          agregado && 'bg-brand text-white hover:bg-brand',
          presionado && 'scale-90',
          className
        )}
      >
        {agregado ? (
          <Check size={16} className="text-white shrink-0" aria-hidden="true" />
        ) : (
          <Plus size={17} className="shrink-0" aria-hidden="true" />
        )}
        <span className="sr-only" aria-live="polite">
          {agregado ? `${producto.nombre} fue agregado al carrito.` : ''}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={alAgregar}
      onPointerDown={alBajarPointer}
      onPointerUp={alLevantarPointer}
      onPointerLeave={alCancelarPointer}
      onPointerCancel={alCancelarPointer}
      aria-label={
        agregado
          ? `${producto.nombre} agregado al carrito`
          : `Agregar ${producto.nombre} al carrito`
      }
      style={{
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
      }}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 cursor-pointer font-sans text-[11px] font-bold uppercase tracking-wider transition-all duration-200 select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
        esOverlay
          ? cn(
              'w-full py-2.5 px-3 bg-black/90 backdrop-blur-xs text-white hover:bg-brand active:scale-[0.98]',
              agregado && 'bg-cobre text-white hover:bg-cobre'
            )
          : cn(
              'w-full py-2 px-3 border border-charcoal/20 bg-white text-charcoal hover:bg-black hover:border-black hover:text-white rounded-xs',
              agregado && 'bg-cobre border-cobre text-white hover:bg-cobre'
            ),
        presionado && 'scale-95',
        className
      )}
    >
      {agregado ? (
        <>
          <Check size={13} className="shrink-0 text-white" aria-hidden="true" />
          <span>Agregado</span>
        </>
      ) : (
        <>
          <ShoppingBag size={13} className="shrink-0" aria-hidden="true" />
          <span>Agregar al carrito</span>
        </>
      )}

      <span className="sr-only" aria-live="polite">
        {agregado ? `${producto.nombre} fue agregado al carrito.` : ''}
      </span>
    </button>
  );
}
