import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import useCarrito from '@/web/hooks/useCarrito';
import { cn } from '@/web/lib/cn';

/**
 * Botón / Ícono del Carrito en el Header de Gianna Moda.
 * Navega directamente a la página completa /carrito dentro de la misma pestaña.
 */
export default function CarritoBoton({ className }) {
  const { cantidad } = useCarrito();

  return (
    <Link
      to="/carrito"
      aria-label={`Ver carrito de compras${cantidad > 0 ? ` (${cantidad} prendas)` : ''}`}
      className={cn(
        "relative flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-full text-charcoal transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer",
        className
      )}
    >
      <ShoppingCart size={30} strokeWidth={2} />

      {cantidad > 0 && (
        <span className="absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 font-sans text-[11px] font-bold text-white shadow-sm">
          {cantidad > 99 ? '99+' : cantidad}
        </span>
      )}
    </Link>
  );
}
