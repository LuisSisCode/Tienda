import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, Minus, Plus, ShoppingBag, ArrowLeft } from 'lucide-react';
import DressPlaceholder from '@/web/components/ui/DressPlaceholder';
import { formatearBs } from '@/web/lib/catalogo';

export default function CarritoLista({
  items,
  quitar,
  cambiarCantidad,
  claveItem,
  vaciar,
}) {
  const navigate = useNavigate();

  const irACatalogo = () => {
    navigate('/catalogo', { replace: true });
  };

  if (!items || items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-cobre/15 bg-surface p-12 text-center shadow-sm">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-alt text-brand">
          <ShoppingBag size={36} strokeWidth={1.5} />
        </div>
        <h2 className="mt-5 font-serif text-2xl font-bold text-charcoal">
          Tu carrito está vacío
        </h2>
        <p className="mt-2 max-w-md font-sans text-sm text-muted">
          Aún no has agregado prendas a tu pedido. Descubre nuestra colección exclusiva de fajas, lencería, vestidos y ropa brasilera.
        </p>
        <button
          type="button"
          onClick={irACatalogo}
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 font-sans text-sm font-bold text-white shadow transition-all hover:bg-brand-dark hover:shadow-md cursor-pointer"
        >
          Explorar Catálogo
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Cabecera del listado */}
      <div className="flex items-center justify-between border-b border-cobre/15 pb-4">
        <h2 className="font-serif text-2xl font-bold text-charcoal">
          Prendas seleccionadas ({items.reduce((s, i) => s + i.cantidad, 0)})
        </h2>
        <button
          type="button"
          onClick={vaciar}
          className="font-sans text-xs font-semibold text-muted hover:text-red-600 transition-colors cursor-pointer"
        >
          Vaciar carrito
        </button>
      </div>

      {/* Lista de productos */}
      <ul className="divide-y divide-cobre/10 rounded-2xl border border-cobre/15 bg-surface shadow-sm">
        {items.map((item) => {
          const clave = claveItem(item);
          const precioUnitario = Number(item.precio ?? item.precioVenta ?? 0);
          const subtotalItem = precioUnitario * item.cantidad;
          const foto = item.foto || item.imagen;

          return (
            <li
              key={clave}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 transition-colors hover:bg-surface-alt/40"
            >
              {/* Imagen y Datos principales */}
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <Link
                  to={item.id ? `/producto/${item.id}` : '#'}
                  className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-alt border border-cobre/15 block group"
                >
                  {foto ? (
                    <img
                      src={foto}
                      alt={item.nombre}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105 duration-300"
                    />
                  ) : (
                    <DressPlaceholder className="h-full w-full" />
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    to={item.id ? `/producto/${item.id}` : '#'}
                    className="font-serif text-base font-bold text-charcoal hover:text-brand transition-colors block line-clamp-1"
                  >
                    {item.nombre}
                  </Link>

                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-sans text-xs text-muted">
                    {item.modalidad && (
                      <span className="inline-flex items-center rounded-md bg-surface-alt px-2 py-0.5 font-semibold text-charcoal border border-cobre/15 capitalize">
                        {item.modalidad === 'alquiler' ? 'Alquiler' : 'Compra'}
                      </span>
                    )}
                    {item.talla && item.talla !== 'Única' && (
                      <span>
                        Talla: <strong className="text-charcoal">{item.talla}</strong>
                      </span>
                    )}
                    {item.color && (
                      <span>
                        Color: <strong className="text-charcoal">{item.color}</strong>
                      </span>
                    )}
                  </div>

                  <p className="mt-2 font-sans text-sm font-bold text-brand sm:hidden">
                    {formatearBs(precioUnitario)}
                  </p>
                </div>
              </div>

              {/* Controles de cantidad, precio y eliminar */}
              <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t border-cobre/10 sm:border-t-0">
                {/* Selector de cantidad */}
                <div className="flex items-center gap-1 rounded-lg border border-cobre/20 bg-surface-alt p-0.5">
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(clave, -1)}
                    aria-label="Disminuir cantidad"
                    className="flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-surface hover:text-charcoal transition-colors cursor-pointer"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="min-w-7 text-center font-sans text-xs font-bold text-charcoal">
                    {item.cantidad}
                  </span>
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(clave, 1)}
                    aria-label="Aumentar cantidad"
                    className="flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-surface hover:text-charcoal transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                  </button>
                </div>

                {/* Subtotal por ítem */}
                <div className="text-right min-w-20">
                  <p className="font-sans text-sm font-bold text-charcoal">
                    {formatearBs(subtotalItem)}
                  </p>
                  {item.cantidad > 1 && (
                    <p className="font-sans text-[11px] text-muted">
                      {formatearBs(precioUnitario)} c/u
                    </p>
                  )}
                </div>

                {/* Botón eliminar */}
                <button
                  type="button"
                  onClick={() => quitar(clave)}
                  aria-label={`Eliminar ${item.nombre}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Enlace para continuar comprando */}
      <div className="pt-2">
        <button
          type="button"
          onClick={irACatalogo}
          className="inline-flex items-center gap-2 font-sans text-sm font-semibold text-brand hover:text-brand-dark transition-colors cursor-pointer"
        >
          <ArrowLeft size={16} />
          Continuar explorando el catálogo
        </button>
      </div>
    </div>
  );
}
