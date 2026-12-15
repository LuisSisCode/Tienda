
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { X, Trash2, Minus, Plus } from 'lucide-react';
import useCarrito from '@/web/hooks/useCarrito';
import DressPlaceholder from '@/web/components/ui/DressPlaceholder';
import { SITE } from '@/web/config/site';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';
import { formatearBs } from '@/web/lib/catalogo';

export default function CarritoPanel() {
  const {
    items,
    abierto,
    total,
    cerrar,
    quitar,
    cambiarCantidad,
    claveItem,
    linkPedido,
  } = useCarrito();
  const { telefono } = useConfiguracion();
  const href = linkPedido(telefono);
  const botonCierreRef = useRef(null);

  // Bloquea el scroll del body, enfoca el botón de cierre y cierra con Escape.
  useEffect(() => {
    if (!abierto) return;

    botonCierreRef.current?.focus();

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') cerrar();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = overflowPrevio;
      window.removeEventListener('keydown', onKey);
    };
  }, [abierto, cerrar]);

  const vacio = items.length === 0;

  return (
    <div
      className={`fixed inset-0 z-[100] ${abierto ? '' : 'pointer-events-none'}`}
      aria-hidden={!abierto}
    >
      {/* Overlay */}
      <div
        onClick={cerrar}
        className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
          abierto ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Tu carrito"
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-2xl transition-transform duration-300 ease-out ${
          abierto ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Encabezado */}
        <header className="flex items-center justify-between border-b border-cobre/15 px-6 py-4">
          <h2 className="font-serif text-xl font-bold text-charcoal">
            Tu Carrito
          </h2>
          <button
            ref={botonCierreRef}
            type="button"
            onClick={cerrar}
            aria-label="Cerrar carrito"
            className="flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-alt hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
          >
            <X size={22} />
          </button>
        </header>

        {/* Contenido */}
        {vacio ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="font-sans text-sm text-muted">
              Tu carrito está vacío.
            </p>
            <Link
              to="/catalogo"
              onClick={cerrar}
              className="font-sans text-sm font-semibold text-brand transition-colors hover:underline"
            >
              Continuar comprando
            </Link>
          </div>
        ) : (
          <ul className="flex-1 divide-y divide-cobre/10 overflow-y-auto px-6">
            {items.map((item) => {
              const clave = claveItem(item);
              const precioMostrar = item.precio || item.precioVenta || 0;

              return (
                <li key={clave} className="flex gap-4 py-5">
                  <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-alt border border-cobre/15">
                    {(item.foto || item.imagen) ? (
                      <img src={item.foto || item.imagen} alt={item.nombre} className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <DressPlaceholder className="h-full w-full" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-serif text-sm font-bold text-charcoal">
                        {item.nombre}
                      </p>
                      <button
                        type="button"
                        onClick={() => quitar(clave)}
                        aria-label={`Quitar ${item.nombre}`}
                        className="flex h-8 w-8 items-center justify-center shrink-0 text-muted transition-colors hover:text-brand cursor-pointer"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <dl className="mt-1 space-y-0.5 font-sans text-xs text-muted">
                      {item.modalidad && (
                        <div>
                          Modalidad:{' '}
                          <span className="font-semibold text-charcoal capitalize">
                            {item.modalidad === 'alquiler' ? 'Alquiler (Se cotiza al confirmar)' : 'Compra'}
                          </span>
                        </div>
                      )}
                      {item.talla && (
                        <div>
                          Talla: <span className="font-semibold text-charcoal">{item.talla}</span>
                        </div>
                      )}
                      {item.color && (
                        <div>
                          Color: <span className="font-semibold text-charcoal">{item.color}</span>
                        </div>
                      )}
                    </dl>

                    <div className="mt-3 flex items-center justify-between">
                      <p className="font-sans text-sm font-bold text-brand">
                        {item.modalidad === 'alquiler' ? `${formatearBs(precioMostrar)} (Alquiler)` : formatearBs(precioMostrar)}
                      </p>

                      <div className="flex items-center gap-1 rounded-full border border-cobre/20 bg-surface-alt">
                        <button
                          type="button"
                          onClick={() => cambiarCantidad(clave, -1)}
                          aria-label="Quitar una unidad"
                          className="flex h-8 w-8 items-center justify-center text-muted transition-colors hover:text-charcoal cursor-pointer"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-6 text-center font-sans text-sm font-semibold text-charcoal">
                          {item.cantidad}
                        </span>
                        <button
                          type="button"
                          onClick={() => cambiarCantidad(clave, 1)}
                          aria-label="Agregar una unidad"
                          className="flex h-8 w-8 items-center justify-center text-muted transition-colors hover:text-charcoal cursor-pointer"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pie */}
        {!vacio && (
          <footer className="border-t border-cobre/15 px-6 py-5 bg-surface space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-sans text-sm text-muted-strong">
                Total Referencial (Compras)
              </span>
              <span className="font-sans text-lg font-bold text-charcoal">
                {formatearBs(total)}
              </span>
            </div>

            <Link
              to="/carrito"
              onClick={cerrar}
              className="block w-full rounded-full bg-brand hover:bg-brand-dark py-3.5 text-center font-sans text-sm font-bold text-white shadow-md transition-all hover:shadow-lg active:scale-95"
            >
              Iniciar Pedido / Finalizar Compra
            </Link>

            {href && (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full rounded-full bg-surface-alt hover:bg-surface-alt/80 border border-cobre/30 py-2.5 text-center font-sans text-xs font-bold text-charcoal transition-colors"
              >
                Consulta rápida por WhatsApp
              </a>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
}


