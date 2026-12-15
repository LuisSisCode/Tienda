import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/web/lib/cn';

/**
 * Encabezado de sección: título serif + subtítulo, con enlace de acción opcional.
 *
 * @param {'left'|'center'} alineacion - 'center' para Colecciones, 'left' para Novedades
 */
export default function SectionHeader({
  titulo,
  subtitulo,
  accion,
  alineacion = 'left',
  tono = 'claro',
  className,
}) {
  const centrado = alineacion === 'center';
  const oscuro = tono === 'oscuro';

  return (
    <div
      className={cn(
        'w-full',
        centrado
          ? 'flex flex-col items-center text-center'
          : 'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className={cn(centrado && 'max-w-2xl')}>
        <h2
          className={cn(
            'font-serif font-bold tracking-tight',
            'text-3xl leading-tight sm:text-4xl lg:text-5xl',
            oscuro ? 'text-white' : 'text-brand'
          )}
        >
          {titulo}
        </h2>

        {subtitulo && (
          <p
            className={cn(
              'mt-2 text-base text-muted',
              oscuro && 'text-gray-400',
              centrado && 'mx-auto'
            )}
          >
            {subtitulo}
          </p>
        )}
      </div>

      {accion?.href && (
        <Link
          to={accion.href}
          className={cn(
            'border border-brand/60 text-brand hover:bg-brand hover:text-white px-5 py-2 text-xs sm:text-sm font-medium uppercase tracking-wider transition-all duration-200',
            centrado && 'mt-6'
          )}
        >
          {accion.texto}
        </Link>
      )}
    </div>
  );
}

