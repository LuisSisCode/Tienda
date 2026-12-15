import React from 'react';
import { Link } from 'react-router-dom';
import CarruselNovedades from './CarruselNovedades';
import EstadoVacio from './EstadoVacio';
import EstadoError from '@/web/components/ui/EstadoError';

/**
 * Sección de Novedades (Home):
 * - Carrusel horizontal de productos con tarjetas de diseño editorial.
 * - Encabezado limpio: "NOVEDADES" en mayúsculas font-serif y botón "VER TODO".
 */
export default function CatalogoSection({
  productos = [],
  cargando = false,
  error = false,
  id = 'catalogo-section',
}) {
  return (
    <section
      id={id}
      aria-label="Escaparate de Novedades"
      className="w-full bg-surface py-10 sm:py-14 font-sans scroll-mt-16 border-t border-cobre/15"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        {/* Encabezado: NOVEDADES */}
        <div className="mb-6 sm:mb-8 flex items-end justify-between border-b border-cobre/15 pb-4">
          <h2
            className="text-charcoal text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-wider"
            style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
          >
            NOVEDADES
          </h2>

          <Link
            to="/catalogo"
            className="border border-charcoal/40 text-charcoal hover:bg-charcoal hover:text-surface px-4 sm:px-6 py-1.5 sm:py-2 text-xs sm:text-sm font-medium uppercase tracking-wider transition-all duration-200"
          >
            Ver todo
          </Link>
        </div>

        {/* Carrusel de Productos en Novedades */}
        {error ? (
          <EstadoError
            titulo="Catálogo no disponible momentáneamente"
            mensaje="No pudimos conectar con el catálogo de la tienda. Podés escribirnos directamente por WhatsApp para consultar las prendas disponibles."
            onReintentar={() => window.location.reload()}
          />
        ) : cargando ? (
          <div className="flex min-h-[300px] items-center justify-center">
            <div className="h-8 w-8 rounded-full border-2 border-cobre border-t-transparent animate-spin" />
          </div>
        ) : productos.length > 0 ? (
          <CarruselNovedades productos={productos} />
        ) : (
          <EstadoVacio hayFiltros={false} />
        )}
      </div>
    </section>
  );
}
