
import { AlertCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/web/lib/cn';

/** Estado de fallo con opción de reintentar. */
export default function EstadoError({
  titulo = 'Algo salió mal',
  mensaje = 'No pudimos cargar esta sección. Intentá de nuevo en unos segundos.',
  onReintentar,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center py-20 px-6',
        className
      )}
    >
      <div className="w-16 h-16 rounded-full bg-brand/10 flex items-center justify-center text-brand">
        <AlertCircle size={28} aria-hidden="true" />
      </div>

      <h3 className="mt-6 font-serif text-xl font-bold text-charcoal">
        {titulo}
      </h3>

      <p className="mt-2 max-w-sm text-sm text-muted leading-relaxed">
        {mensaje}
      </p>

      {onReintentar && (
        <button
          type="button"
          onClick={onReintentar}
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-brand px-6 py-3 text-sm font-bold uppercase tracking-wider text-brand transition-all hover:bg-brand hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <RotateCcw size={16} aria-hidden="true" />
          Reintentar
        </button>
      )}
    </div>
  );
}

