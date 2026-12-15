import React from 'react';
import { useNavigate } from 'react-router-dom';
import SafeImage from '@/web/components/ui/SafeImage';
import BotonAgregarTarjeta from '@/web/components/producto/BotonAgregarTarjeta';
import Badge from '@/web/components/ui/Badge';
import { formatearBs } from '@/web/lib/catalogo';

/**
 * Tarjeta de Producto estilo Editorial:
 * - variante="default": Novedades & Catálogo (con botón circular flotante y categoría).
 * - variante="minimal": También te puede interesar (foto limpia sin botón ni badges, nombre en mayúsculas sans bold, precio).
 */
export default function TarjetaProducto({
  producto,
  variante = 'default',
  modoAdmin = false,
  onEliminar,
}) {
  const navigate = useNavigate();

  if (!producto) return null;

  const {
    id,
    nombre,
    categoria,
    foto,
    precioVenta,
    precioOriginal,
    precioAlquiler,
    permiteAlquiler,
    piezaUnica,
    disponible,
  } = producto;

  const esMinimal = variante === 'minimal';
  const href = `/producto/${id}`;

  const alHacerClicTarjeta = (e) => {
    if (id) {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
        const seccionPadre = e?.currentTarget?.closest?.('section[id]');
        if (seccionPadre && seccionPadre.id) {
          sessionStorage.setItem('gianna_inicio_scroll_section', seccionPadre.id);
        } else {
          const cat = (categoria || '').toLowerCase();
          if (cat.includes('faja')) {
            sessionStorage.setItem('gianna_inicio_scroll_section', 'seccion-fajas');
          } else {
            sessionStorage.setItem('gianna_inicio_scroll_section', 'catalogo-section');
          }
        }
      }
      navigate(href);
    }
  };

  const tieneDescuento =
    precioOriginal && Number(precioOriginal) > Number(precioVenta);

  return (
    <article
      onClick={alHacerClicTarjeta}
      className="group flex flex-col bg-transparent overflow-hidden font-sans cursor-pointer relative select-none"
    >
      {/* 1. Contenedor de Imagen con Aspect Ratio 3:4 Fijo y fondo limpio */}
      <div className="relative block w-full aspect-[3/4] overflow-hidden bg-white/90 border border-cobre/10 rounded-sm">
        <div className="absolute inset-3 sm:inset-4 flex items-center justify-center">
          <SafeImage
            src={foto}
            alt={nombre}
            fill
            fit="contain"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="w-full h-full object-contain object-center transition-transform duration-300 ease-out"
          />
        </div>

        {/* Badges superiores (solo en variante default) */}
        {!esMinimal && (
          <div className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-55px)] flex-wrap gap-1">
            {!disponible && (
              <span className="rounded-xs bg-black/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Agotado
              </span>
            )}

            {disponible && piezaUnica && (
              <Badge variante="cobre">Modelo único</Badge>
            )}

            {permiteAlquiler && (
              <Badge variante="marca">Alquiler</Badge>
            )}
          </div>
        )}

        {/* Botón Circular "+" (solo en variante default) */}
        {!esMinimal && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 z-20"
          >
            <BotonAgregarTarjeta producto={producto} variante="circular" />
          </div>
        )}

        {/* Overlay de administración: SOLO si modoAdmin === true */}
        {modoAdmin && onEliminar && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-30 bg-charcoal/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-3"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEliminar(id);
              }}
              className="px-3 py-1.5 bg-red-600 text-white rounded text-xs font-semibold hover:bg-red-700 transition-colors"
            >
              Eliminar
            </button>
          </div>
        )}
      </div>

      {/* 2. Información del Producto */}
      {esMinimal ? (
        /* Estilo Minimalista para "También te puede interesar" */
        <div className="flex flex-1 flex-col pt-3 pb-1 px-0.5">
          {/* Nombre en mayúsculas sans bold (14-15px) */}
          <h3 className="text-xs sm:text-[14px] font-bold font-sans text-charcoal uppercase tracking-wide line-clamp-1 group-hover:text-brand transition-colors">
            {nombre}
          </h3>

          {/* Precio con descuento (si existe) o precio normal bold */}
          <div className="mt-1 flex items-baseline flex-wrap gap-1.5">
            {tieneDescuento && (
              <span className="text-xs font-sans text-muted line-through">
                {formatearBs(precioOriginal)}
              </span>
            )}
            <span
              className={`text-xs sm:text-sm font-bold font-sans ${
                tieneDescuento ? 'text-brand' : 'text-charcoal'
              }`}
            >
              {formatearBs(precioVenta)}
            </span>
          </div>
        </div>
      ) : (
        /* Estilo Estándar Editorial para Novedades y Catálogo */
        <div className="flex flex-1 flex-col pt-3 pb-1 px-0.5">
          {categoria && (
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-muted line-clamp-1 mb-0.5">
              {categoria}
            </span>
          )}

          <h3 className="text-[15px] sm:text-base font-serif font-normal text-charcoal tracking-wide line-clamp-1 group-hover:text-brand transition-colors">
            {nombre}
          </h3>

          <div className="mt-1 flex items-baseline gap-2">
            <p className="text-sm font-medium font-sans text-charcoal">
              {formatearBs(precioVenta)}
            </p>
            {permiteAlquiler && (
              <span className="text-xs font-normal text-muted-strong font-sans">
                Alquiler {formatearBs(precioAlquiler)}
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
