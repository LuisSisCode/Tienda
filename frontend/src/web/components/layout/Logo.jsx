import { Link } from 'react-router-dom';
import { cn } from '@/web/lib/cn';

export default function Logo({
  uso = 'header',
  variante = 'claro',
  className,
  onClick,
}) {
  const oscuro = variante === 'oscuro';

  const clasesTamano = {
    header: {
      palabra: 'text-[22px] min-[380px]:text-[26px] sm:text-[28px]',
      subtexto: 'text-[9px] min-[380px]:text-[10px] sm:text-[11px]',
      espaciadoSub: 'mt-[2px]',
    },
    footer: {
      palabra: 'text-[28px] sm:text-[32px]',
      subtexto: 'text-[11px] sm:text-[12px]',
      espaciadoSub: 'mt-[3px]',
    },
    compacto: {
      palabra: 'text-[20px]',
      subtexto: 'text-[8px]',
      espaciadoSub: 'mt-[2px]',
    },
  }[uso] || { palabra: 'text-[22px]', subtexto: 'text-[9px]', espaciadoSub: 'mt-[2px]' };

  return (
    <Link
      to="/"
      onClick={onClick}
      aria-label="Gianna Moda — Ir al inicio"
      className={cn(
        'group inline-flex flex-col items-center justify-center select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded py-0.5 px-0.5',
        oscuro ? 'text-white hover:text-white/80' : 'text-charcoal hover:text-charcoal/80',
        className
      )}
    >
      <div className="text-center leading-none flex flex-col items-center">
        <span
          className={cn(
            'font-serif uppercase tracking-[0.05em] font-medium leading-none',
            clasesTamano.palabra
          )}
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          Gianna
        </span>
        <div
          className={cn(
            'font-sans uppercase tracking-[0.2em] font-normal leading-none',
            oscuro ? 'text-gray-300' : 'text-cobre', 
            clasesTamano.subtexto,
            clasesTamano.espaciadoSub
          )}
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          Moda
        </div>
      </div>
    </Link>
  );
}
