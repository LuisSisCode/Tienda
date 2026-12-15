import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import SafeImage from '@/web/components/ui/SafeImage';

import heroIzquierda from '@/assets/hero/hero-izquierda.jpg';
import heroDerecha from '@/assets/hero/hero-derecha.jpg';

/**
 * Sección de Colección Dinámica (Diseño Editorial con 2 fotos):
 * - Muestra el titular editorial a la izquierda con botón "VER COLECCIÓN".
 * - A la derecha muestra el collage asimétrico de 2 fotos (Foto Principal 3:4 y Foto Secundaria 4:5).
 * - Carga las fotos configuradas desde el panel de administración o usa fallback a productos/hero.
 */
export default function SeccionColeccionDinamica({
  coleccion,
  productos = [],
  id,
}) {
  if (!coleccion || coleccion.activo === false) return null;

  const {
    titulo = 'GIANNA MODA',
    subtitulo = 'Nacimos con la pasión de ofrecer moda exclusiva y de alta calidad que resalte la belleza y seguridad de cada mujer. Especializados en auténticas fajas colombianas de alta compresión y los mejores diseños brasileros, combinamos elegancia, confort y tendencia para acompañarte en cada momento especial.',
    texto_script = 'NUESTRA HISTORIA',
    categoria_slug,
    fotos = [],
    imagen,
  } = coleccion;

  const slug = (categoria_slug || '').toLowerCase() || 'ropa-colombiana-y-brasilera';
  const urlColeccion = `/catalogo?cat=${encodeURIComponent(slug)}`;
  const urlUbicacion = '/ubicacion';

  const fotosArray = useMemo(() => {
    if (Array.isArray(fotos) && fotos.length > 0) {
      return fotos
        .map((f) => (typeof f === 'string' ? f : (f?.url || f?.preview || '')))
        .filter((u) => typeof u === 'string' && u.trim().length > 0);
    }
    if (imagen) {
      const u = typeof imagen === 'string' ? imagen : (imagen?.url || imagen?.preview || '');
      return typeof u === 'string' && u.trim().length > 0 ? [u] : [];
    }
    return [];
  }, [fotos, imagen]);

  const fotoPrincipal = fotosArray[0] || heroDerecha;
  const fotoSecundaria = fotosArray[1] || heroIzquierda;

  const seccionId = id || `seccion-coleccion-${coleccion.id_coleccion || 'custom'}`;

  return (
    <section
      id={seccionId}
      aria-label={titulo}
      className="w-full bg-surface py-14 sm:py-18 lg:py-24 font-sans scroll-mt-16 border-t border-cobre/15 overflow-hidden"
    >
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Bloque Izquierdo: Contenido Editorial */}
          <div className="lg:col-span-5 flex flex-col justify-center items-start space-y-5 sm:space-y-6">
            {texto_script && (
              <span className="text-xs font-bold uppercase tracking-widest text-muted-strong">
                {texto_script}
              </span>
            )}

            <h2
              className="text-charcoal text-3xl sm:text-4xl lg:text-5xl font-bold font-serif tracking-tight leading-tight uppercase"
              style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
            >
              {titulo}
            </h2>

            {subtitulo && (
              <p className="text-muted-strong text-sm sm:text-base leading-relaxed max-w-md">
                {subtitulo}
              </p>
            )}

            <div className="pt-3 w-full sm:w-auto">
              <Link
                to={urlUbicacion}
                className="inline-block w-full sm:w-auto text-center border border-charcoal text-charcoal hover:bg-charcoal hover:text-surface py-3.5 px-8 text-xs sm:text-sm font-bold uppercase tracking-wider transition-all duration-300 shadow-xs hover:shadow-md cursor-pointer select-none active:scale-95"
              >
                DÓNDE NOS ENCONTRAMOS
              </Link>
            </div>
          </div>

          {/* Bloque Derecho: Collage Editorial Asimétrico de 2 Imágenes */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center">
            {/* Imagen Principal Grande (3/4) */}
            <Link
              to={urlUbicacion}
              onClick={() => {
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
                  sessionStorage.setItem('gianna_inicio_scroll_section', seccionId);
                }
              }}
              aria-label={`Ver colección ${titulo} - Foto Principal`}
              className="sm:col-span-7 group relative aspect-[3/4] overflow-hidden bg-neutral-100 border border-cobre/10 block cursor-pointer rounded-sm shadow-2xs hover:shadow-md transition-shadow duration-300"
            >
              <SafeImage
                src={fotoPrincipal}
                fallbackSrc={heroDerecha}
                alt={`${titulo} - Foto Principal`}
                fit="cover"
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 35vw"
                className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
              />
            </Link>

            {/* Imagen Secundaria Compuesta (4/5) */}
            <div className="sm:col-span-5 flex flex-col gap-4 sm:gap-6">
              <Link
                to={urlUbicacion}
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    sessionStorage.setItem('gianna_inicio_scroll_y', window.scrollY.toString());
                    sessionStorage.setItem('gianna_inicio_scroll_section', seccionId);
                  }
                }}
                aria-label={`Ver colección ${titulo} - Foto Secundaria`}
                className="group relative aspect-[4/5] overflow-hidden bg-neutral-100 border border-cobre/10 block cursor-pointer rounded-sm shadow-2xs hover:shadow-md transition-shadow duration-300"
              >
                <SafeImage
                  src={fotoSecundaria}
                  fallbackSrc={heroIzquierda}
                  alt={`${titulo} - Foto Secundaria`}
                  fit="cover"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 25vw"
                  className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
