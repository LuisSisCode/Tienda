import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import useCarrito from '@/web/hooks/useCarrito';
import CarritoLista from '@/web/modules/carrito/components/CarritoLista';
import CheckoutForm from '@/web/modules/carrito/components/CheckoutForm';
import { SITE } from '@/web/config/site';

/**
 * Página Principal de Carrito y Checkout de Gianna Moda (/carrito).
 */
export default function CarritoPage() {
  const {
    items,
    total,
    quitar,
    cambiarCantidad,
    claveItem,
    vaciar,
  } = useCarrito();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `Tu Carrito y Pedido | ${SITE.nombre}`;
  }, []);

  const totalPrendas = items.reduce((sum, item) => sum + item.cantidad, 0);

  return (
    <div className="min-h-[80vh] bg-surface py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* ── Breadcrumb ────────────────────────────────────────────────────── */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 font-sans text-xs uppercase tracking-wider text-muted">
          <Link to="/" className="hover:text-charcoal transition-colors">
            Inicio
          </Link>
          <ChevronRight size={12} className="text-cobre" />
          <Link to="/catalogo" className="hover:text-charcoal transition-colors">
            Catálogo
          </Link>
          <ChevronRight size={12} className="text-cobre" />
          <span className="font-bold text-brand">Carrito y Finalizar Compra</span>
        </nav>

        {/* ── Encabezado de Página ────────────────────────────────────────── */}
        <header className="mb-8">
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-charcoal">
            Bolsa de Compras
          </h1>
          <p className="mt-2 font-sans text-sm text-muted max-w-2xl">
            Revisa tus prendas seleccionadas, completa tus datos de entrega y envía tu pedido directamente a WhatsApp para coordinar con una asesora.
          </p>
        </header>

        {/* ── Contenido Principal (2 columnas en desktop / 1 en mobile) ─────── */}
        {items.length === 0 ? (
          <CarritoLista
            items={items}
            quitar={quitar}
            cambiarCantidad={cambiarCantidad}
            claveItem={claveItem}
            vaciar={vaciar}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Columna Izquierda: Listado de Productos */}
            <div className="lg:col-span-7 xl:col-span-8">
              <CarritoLista
                items={items}
                quitar={quitar}
                cambiarCantidad={cambiarCantidad}
                claveItem={claveItem}
                vaciar={vaciar}
              />
            </div>

            {/* Columna Derecha: Formulario y Resumen de Checkout */}
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24">
              <CheckoutForm
                items={items}
                total={total}
                onPedidoExitoso={() => {
                  vaciar();
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
