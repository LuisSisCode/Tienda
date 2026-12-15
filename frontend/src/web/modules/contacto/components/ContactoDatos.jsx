import { MapPin, Clock, MessageCircle } from 'lucide-react';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import RedesSociales from '@/web/components/ui/RedesSociales';

function Dato({ icono: Icono, titulo, children }) {
  return (
    <li className="flex items-start gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-alt text-brand border border-cobre/20 shadow-sm">
        <Icono size={20} strokeWidth={2} />
      </span>
      <div>
        <p className="font-serif text-base font-bold text-charcoal">{titulo}</p>
        <div className="mt-0.5 font-sans text-sm leading-relaxed text-muted-strong">
          {children}
        </div>
      </div>
    </li>
  );
}

export default function ContactoDatos() {
  const configuracion = useConfiguracion() || {};
  const linkWa = linkWhatsApp(configuracion.telefono, 'Hola, vengo de la página web de GIANNA.');
  const tieneDatos = Boolean(configuracion.direccion || configuracion.horario_atencion || (configuracion.telefono && linkWa));

  return (
    <div className="rounded-3xl bg-surface border border-cobre/15 p-8 shadow-sm md:p-10">
      <h2 className="mb-8 font-serif text-2xl font-bold text-charcoal md:text-3xl">
        Nuestros Datos
      </h2>

      {tieneDatos ? (
        <ul className="flex flex-col gap-6">
          {configuracion.direccion && (
            <Dato icono={MapPin} titulo="Ubicación">
              {configuracion.direccion}
            </Dato>
          )}

          {configuracion.horario_atencion && (
            <Dato icono={Clock} titulo="Horario de Atención">
              {configuracion.horario_atencion}
            </Dato>
          )}

          {configuracion.telefono && linkWa && (
            <Dato icono={MessageCircle} titulo="WhatsApp">
              <a
                href={linkWa}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-brand"
              >
                {configuracion.telefono}
              </a>
            </Dato>
          )}
        </ul>
      ) : (
        <p className="font-sans text-sm leading-relaxed text-muted">
          Estamos actualizando nuestros canales de atención directa. Puedes contactarnos a través de nuestras redes sociales oficiales.
        </p>
      )}

      <div className="my-8 border-t border-cobre/15" />

      <h3 className="mb-4 font-serif text-lg font-bold text-charcoal">
        Síguenos en Redes Sociales
      </h3>
      <RedesSociales forma="full" />
    </div>
  );
}
