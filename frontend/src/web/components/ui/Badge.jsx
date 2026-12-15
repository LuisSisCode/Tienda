import { cn } from '@/web/lib/cn';

const VARIANTES = {
  oscuro: 'bg-charcoal-deep text-white',
  cobre: 'bg-cobre text-white',
  marca: 'bg-brand text-white',
  neutro: 'bg-surface-alt text-muted-strong',
  contorno: 'border border-cobre-dark text-cobre-dark bg-transparent',
};

/** Etiqueta breve. Se usa para "NUEVO" (variante cobre) y "ALQUILER" (marca). */
export default function Badge({
  children,
  variante = 'cobre',
  className,
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-2.5 py-1',
        'text-[10px] font-bold uppercase tracking-wider leading-none',
        VARIANTES[variante] ?? VARIANTES.cobre,
        className
      )}
    >
      {children}
    </span>
  );
}

