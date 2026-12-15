import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Clock, MessageCircle } from 'lucide-react';
import Logo from './Logo';
import RedesSociales from '@/web/components/ui/RedesSociales';
import { SITE } from '@/web/config/site';
import { FOOTER_ENLACES } from '@/web/config/navigation';
import { getCategorias } from '@/web/lib/api/categorias';
import { getConfiguracion } from '@/web/lib/api/configuracion';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import { normalizarCategorias } from '@/web/lib/mappers/categoria';

import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

function TituloColumna({ children }) {
  return <h3 className="font-serif text-lg font-bold text-white">{children}</h3>;
}

export default function Footer() {
  const configuracion = useConfiguracion() || {};
  const [categoriasFooter, setCategoriasFooter] = useState([]);

  useEffect(() => {
    getCategorias().then((inventariosRaw) => {
      const inventarios = normalizarCategorias(inventariosRaw);
      setCategoriasFooter(
        inventarios.slice(0, 4).map((inv) => ({
          nombre: inv.nombre,
          href: `/catalogo?cat=${encodeURIComponent(inv.slug || inv.nombre)}`,
        }))
      );
    });
  }, []);

  const linkWa = linkWhatsApp(configuracion.telefono, 'Hola, escribo desde la página web.');

  return (
    <footer className="border-t border-white/10 bg-charcoal-deep pt-16 pb-8 text-gray-400">
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Marca */}
          <div>
            <Logo uso="footer" variante="oscuro" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed">
              {SITE.descripcion}
            </p>
            <RedesSociales className="mt-6" />
          </div>

          {/* Enlaces */}
          <div>
            <TituloColumna>Enlaces Rápidos</TituloColumna>
            <ul className="mt-5 space-y-3">
              {FOOTER_ENLACES.map(({ nombre, href }) => (
                <li key={nombre}>
                  <Link
                    to={href}
                    className="text-[15px] transition-colors hover:text-white"
                  >
                    {nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Categorías */}
          <div>
            <TituloColumna>Categorías</TituloColumna>
            <ul className="mt-5 space-y-3">
              {categoriasFooter.map(({ nombre, href }) => (
                <li key={nombre}>
                  <Link
                    to={href}
                    className="text-[15px] transition-colors hover:text-white"
                  >
                    {nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contacto */}
          <div>
            <TituloColumna>Contacto</TituloColumna>
            <ul className="mt-5 space-y-4 text-[15px]">
              {configuracion.direccion && (
                <li className="flex items-start gap-3">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-cobre" aria-hidden="true" />
                  <span>{configuracion.direccion}</span>
                </li>
              )}
              {configuracion.horario_atencion && (
                <li className="flex items-start gap-3">
                  <Clock size={18} className="mt-0.5 shrink-0 text-cobre" aria-hidden="true" />
                  <span>{configuracion.horario_atencion}</span>
                </li>
              )}
              {configuracion.telefono && linkWa && (
                <li className="flex items-start gap-3">
                  <MessageCircle size={18} className="mt-0.5 shrink-0 text-cobre" aria-hidden="true" />
                  <a
                    href={linkWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    {configuracion.telefono}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-[13px] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-gray-500">
            © {new Date().getFullYear()} {SITE.nombre}. Todos los derechos reservados.
          </p>
          <p className="text-gray-600">Moda brasilera y colombiana</p>
        </div>
      </div>
    </footer>
  );
}
