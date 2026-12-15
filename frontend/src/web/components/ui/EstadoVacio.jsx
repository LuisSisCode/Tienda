import { PackageOpen } from 'lucide-react';
import { cn } from '@/web/lib/cn';

/** Estado neutro cuando una consulta no devuelve resultados. */
export default function EstadoVacio({
  titulo = 'No encontramos prendas',
  descripcion = 'Probá con otra categoría o volvé más tarde.',
  icono: Icono = PackageOpen,
  accion,
  className,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-20 px-6',
        className
      )}
    >
      <div className="w-16 h-16 rounded-full bg-surface-alt flex items-center justify-center text-muted">
        <Icono size={28} aria-hidden="true" />
      </div>

      <h3 className="mt-6 font-serif text-xl font-bold text-charcoal">
        {titulo}
      </h3>

      <p className="mt-2 max-w-sm text-sm text-muted leading-relaxed">
        {descripcion}
      </p>

      {accion && <div className="mt-6">{accion}</div>}
    </div>
  );
}

