/**
 * Placeholder neutro para prendas sin fotografía.
 * Server Component: no tiene estado ni eventos.
 * Nunca muestra iconos ajenos al rubro (nada de hojas ni cámaras).
 */
import { cn } from '@/web/lib/cn';

export default function DressPlaceholder({
  className = 'w-full h-full',
  iconSize = 48,
  showLabel = true,
  labelText = 'PROXIMAMENTE',
}) {
  return (
    <div
      className={cn(
        'bg-surface-alt flex flex-col items-center justify-center text-muted select-none',
        className
      )}
      role="img"
      aria-label="Imagen no disponible"
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="currentColor"
        aria-hidden="true"
        className="opacity-60 text-muted-strong"
      >
        <path d="M32 6 C30 6 28.5 7.5 28.5 9.5 C28.5 11.2 29.8 12.5 31 14.5 L24 20 L27 32 L20 54 L44 54 L37 32 L40 20 L33 14.5 C34.2 12.5 35.5 11.2 35.5 9.5 C35.5 7.5 34 6 32 6 Z M32 8 C32.8 8 33.5 8.7 33.5 9.5 C33.5 10.6 32.2 11.8 31.2 13.2 C30.2 11.8 28.9 10.6 28.9 9.5 C28.9 8.7 29.6 8 32 8 Z" />
      </svg>
      {showLabel && (
        <span className="text-[10px] font-bold mt-2 uppercase tracking-widest leading-none text-muted-strong">
          {labelText}
        </span>
      )}
    </div>
  );
}

