import { Link } from 'react-router-dom';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

export default function ContactoAsesoria() {
  const configuracion = useConfiguracion() || {};
  const href = linkWhatsApp(configuracion.telefono, 'Hola, necesito asesoría para elegir mi talla.');

  return (
    <div className="flex flex-col items-center justify-center rounded-3xl bg-linear-to-br from-charcoal via-charcoal-deep to-charcoal p-8 text-center shadow-xl md:p-12">
      <h2 className="mb-4 font-serif text-3xl font-bold text-white md:text-4xl">
        ¿Dudas sobre tu talla?
      </h2>

      <p className="mb-8 max-w-md font-sans text-sm leading-relaxed text-surface-alt/80 md:text-base">
        {href
          ? 'Nuestras asesoras están listas para ayudarte a elegir la prenda perfecta. Escríbenos directamente por WhatsApp para una atención inmediata.'
          : 'Nuestras asesoras están listas para ayudarte a elegir la prenda perfecta. Contáctanos por nuestras redes sociales para una atención personalizada.'}
      </p>

      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-brand px-8 py-4 font-sans text-sm font-bold tracking-wider text-white uppercase shadow-lg transition-all hover:scale-105 hover:bg-brand-dark active:scale-95 cursor-pointer"
        >
          Chatear con una asesora
        </a>
      ) : (
        <Link
          to="/catalogo"
          className="rounded-full bg-brand px-8 py-4 font-sans text-sm font-bold tracking-wider text-white uppercase shadow-lg transition-all hover:scale-105 hover:bg-brand-dark active:scale-95"
        >
          Explorar catálogo
        </Link>
      )}
    </div>
  );
}
