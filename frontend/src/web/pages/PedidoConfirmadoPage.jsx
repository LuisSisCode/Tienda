import React, { useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { ShoppingBag, MessageCircle, ChevronRight, Clock, CreditCard } from 'lucide-react';
import useCarrito from '@/web/hooks/useCarrito';
import { formatearBs } from '@/web/lib/catalogo';
import { SITE } from '@/web/config/site';
import { linkPedidoWhatsApp } from '@/web/lib/whatsapp';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

/**
 * Página de Confirmación: Detalles del Pedido (/pedido-confirmado).
 * Diseño limpio con número de pedido técnico, con códigos en cada prenda y datos ordenados.
 */
export default function PedidoConfirmadoPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { vaciar } = useCarrito();
  const { telefono: telefonoConfig } = useConfiguracion();

  const pedido = location.state?.pedido;

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `Detalles del Pedido | ${SITE.nombre}`;
  }, []);

  const manejarSeguirComprando = () => {
    vaciar();
    navigate('/catalogo', { replace: true });
  };

  if (!pedido) {
    return (
      <div className="min-h-[70vh] bg-surface py-16 px-4 text-center">
        <div className="mx-auto max-w-md rounded-2xl border border-cobre/20 bg-surface-alt p-8 shadow-sm">
          <ShoppingBag size={44} className="mx-auto text-muted mb-3" />
          <h2 className="font-serif text-2xl font-bold text-charcoal">No hay pedido activo</h2>
          <p className="mt-2 font-sans text-sm text-muted">
            No se encontraron datos de un detalle de pedido reciente para mostrar.
          </p>
          <button
            type="button"
            onClick={manejarSeguirComprando}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-brand px-6 py-3 font-sans text-sm font-bold text-white shadow-sm hover:bg-brand-dark transition-all cursor-pointer"
          >
            Ir al catálogo
          </button>
        </div>
      </div>
    );
  }

  const { cliente, items = [], subtotal } = pedido;

  const manejarEnviarWhatsApp = () => {
    const telefonoGianna = telefonoConfig || SITE.telefono || '59178328419';
    const urlDirecta = linkPedidoWhatsApp(telefonoGianna, pedido);
    if (urlDirecta) {
      window.open(urlDirecta, '_blank', 'noopener,noreferrer');
    }
    vaciar();
  };

  return (
    <div className="min-h-[85vh] bg-surface py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl xl:max-w-6xl">
        {/* Breadcrumb superior */}
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 font-sans text-xs uppercase tracking-wider text-muted">
          <Link to="/" className="hover:text-charcoal transition-colors">
            Inicio
          </Link>
          <ChevronRight size={12} className="text-cobre" />
          <span className="font-bold text-brand">Detalles del Pedido</span>
        </nav>

        {/* Tarjeta Principal */}
        <div className="bg-surface border border-cobre/25 rounded-2xl p-8 sm:p-12 lg:p-14 shadow-sm space-y-8">
          {/* Encabezado */}
          <div>
            <h3 className="font-serif text-3xl sm:text-4xl font-bold text-charcoal tracking-tight">
              Detalles del Pedido
            </h3>
            <p className="mt-1 font-sans text-sm text-muted">
              Estamos registrando tu pedido, observa el detalle a continuación para mayor claridad:
            </p>
          </div>

          <div className="border-t border-cobre/15" />

          {/* Resumen de Productos */}
          <div className="space-y-3 pt-2">
            <h2 className="font-serif text-sm font-bold text-charcoal uppercase tracking-wider">
              Resumen de productos
            </h2>

            <div className="space-y-3">
              {items.map((item, idx) => {
                const precio = Number(item.precio ?? item.precioVenta ?? 0);
                const subtotalItem = precio * (item.cantidad || 1);

                return (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-alt border border-cobre/15 rounded-xl p-4 text-xs sm:text-sm"
                  >
                    <div className="space-y-1.5">
                      <p className="font-serif font-bold text-charcoal text-sm sm:text-base">
                        {item.nombre}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-xs text-muted">
                        {item.codigoBarra && (
                          <span className="font-mono text-[11px] font-bold text-brand bg-surface border border-cobre/20 px-2 py-0.5 rounded">
                            {item.codigoBarra}
                          </span>
                        )}
                        {item.talla && item.talla !== 'Única' && (
                          <span>Talla: <strong className="text-charcoal">{item.talla}</strong></span>
                        )}
                        {item.color && (
                          <span>Color: <strong className="text-charcoal">{item.color}</strong></span>
                        )}
                        {item.modalidad === 'alquiler' && (
                          <span className="text-brand font-medium">(Alquiler)</span>
                        )}
                        <span className="text-cobre/60">·</span>
                        <span>{formatearBs(precio)} × {item.cantidad}</span>
                      </div>
                    </div>
                    <span className="font-sans text-sm sm:text-base font-bold text-charcoal sm:text-right shrink-0">
                      {formatearBs(subtotalItem)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Totales */}
          <div className="border-t border-cobre/15 pt-4 space-y-2.5 font-sans text-xs sm:text-sm">
            <div className="flex justify-between text-muted">
              <span>Subtotal</span>
              <span className="font-semibold text-charcoal">{formatearBs(subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Envío</span>
              <span className="font-semibold text-cobre">A coordinar</span>
            </div>
            <div className="flex justify-between font-bold text-charcoal pt-3 border-t border-cobre/15 text-sm sm:text-base">
              <span className="font-serif text-base font-bold text-charcoal">Total</span>
              <span className="font-sans text-xl font-bold text-brand">{formatearBs(subtotal)}</span>
            </div>
          </div>

          {/* Datos del Cliente */}
          <div className="bg-surface-alt border border-cobre/15 rounded-xl p-5 sm:p-6 space-y-3.5 font-sans">
            <h3 className="font-serif text-sm font-bold text-charcoal uppercase tracking-wider">
              Datos del cliente
            </h3>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Nombre
              </p>
              <p className="text-xs sm:text-sm font-medium text-charcoal mt-0.5">
                {cliente.nombre}
              </p>
            </div>

            {cliente.correo && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  Correo
                </p>
                <p className="text-xs sm:text-sm font-medium text-charcoal mt-0.5">
                  {cliente.correo}
                </p>
              </div>
            )}

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Teléfono
              </p>
              <p className="text-xs sm:text-sm font-medium text-charcoal mt-0.5">
                {cliente.telefono}
              </p>
            </div>

            {/* Lugar de envío estructurado */}
            <div className="pt-1 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                📍 Lugar de envío
              </p>

              <div className="bg-surface border border-cobre/20 rounded-xl p-3.5 space-y-2 font-sans text-xs">
                {/* Ciudad */}
                <div className="flex items-start gap-2">
                  <span className="text-muted font-medium w-20 shrink-0">Ciudad</span>
                  <span className="font-semibold text-charcoal">
                    {cliente.ciudad || cliente.destino || '—'}
                  </span>
                </div>

                {/* Zona (solo si existe) */}
                {cliente.zona && (
                  <div className="flex items-start gap-2">
                    <span className="text-muted font-medium w-20 shrink-0">Zona</span>
                    <span className="font-semibold text-charcoal">{cliente.zona}</span>
                  </div>
                )}

                {/* Dirección */}
                {cliente.direccion && (
                  <div className="flex items-start gap-2">
                    <span className="text-muted font-medium w-20 shrink-0">Dirección</span>
                    <span className="font-semibold text-charcoal">{cliente.direccion}</span>
                  </div>
                )}

                {/* Fallback: destino plano (retrocompatibilidad) */}
                {!cliente.ciudad && !cliente.direccion && cliente.destino && (
                  <div className="flex items-start gap-2">
                    <span className="text-muted font-medium w-20 shrink-0">Destino</span>
                    <span className="font-semibold text-charcoal">{cliente.destino}</span>
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Nota informativa */}
          <div className="bg-surface-alt border border-cobre/30 rounded-xl p-4 text-center font-sans text-xs text-charcoal font-medium">
            Tu pedido será confirmado por WhatsApp. El pago no se realiza en esta página.
          </div>

          {/* Botones al final (side by side en desktop) */}
          <div className="flex flex-col sm:flex-row items-center gap-4 pt-2">
            <button
              type="button"
              onClick={manejarEnviarWhatsApp}
              className="w-full sm:flex-1 rounded-full bg-whatsapp hover:bg-whatsapp-dark py-4 px-6 font-sans text-xs sm:text-sm font-bold text-white shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle size={18} />
              Enviar pedido por WhatsApp
            </button>

            <button
              type="button"
              onClick={manejarSeguirComprando}
              className="w-full sm:flex-1 rounded-full border border-cobre/40 hover:bg-surface-alt text-charcoal py-4 px-6 font-sans text-xs sm:text-sm font-bold text-center transition-all cursor-pointer"
            >
              Seguir comprando
            </button>
          </div>
        </div>
      </div>
    </div >
  );
}
