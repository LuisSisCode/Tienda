import { MessageCircle, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

export default function FloatingActions() {
  const { telefono } = useConfiguracion();
  const hrefWhatsApp = linkWhatsApp(telefono, 'Hola, escribo desde la página web.');

  return (
    <div className="fixed right-5 bottom-5 sm:right-6 sm:bottom-6 z-50 flex flex-col gap-3 items-center">
      {/* Botón Flotante de Ubicación */}
      <Link
        to="/ubicacion"
        aria-label="Ver ubicación y dirección de la tienda"
        className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-charcoal text-white shadow-xl transition-all duration-300 hover:scale-110 active:scale-95 hover:bg-black border border-white/20 cursor-pointer group"
        title="Ver ubicación de la tienda"
      >
        <MapPin size={21} className="transition-transform group-hover:-translate-y-0.5 text-cobre" />
      </Link>

      {/* Botón Flotante de WhatsApp */}
      {hrefWhatsApp && (
        <a
          href={hrefWhatsApp}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir por WhatsApp"
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-whatsapp text-white shadow-xl transition-all duration-300 hover:scale-110 active:scale-95 cursor-pointer"
          title="Consultar por WhatsApp"
        >
          <MessageCircle size={22} />
        </a>
      )}
    </div>
  );
}
