
import { Link } from 'react-router-dom';
import SafeImage from '@/web/components/ui/SafeImage';
import Badge from '@/web/components/ui/Badge';
import BotonAgregarTarjeta from './BotonAgregarTarjeta';
import { formatearPrecio } from '@/web/lib/format';
import { cn } from '@/web/lib/cn';

/**
 * Tarjeta de producto responsive para la home (Novedades) y catálogo.
 */
export default function ProductoCard({ producto, prioridad = false, className }) {
    if (!producto) return null;

    const { nombre, categoria, imagen, precioVenta, esNuevo, permiteAlquiler, href } =
        producto;

    return (
        <Link
      to={href || '#'}
            className={cn(
                'group flex flex-col overflow-hidden rounded-2xl border border-cobre/15 bg-surface shadow-sm',
                'transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
                className
            )}
        >
            {/* Imagen */}
            <div className="relative aspect-3/4 w-full overflow-hidden bg-white/90">
                <div className="absolute inset-3 sm:inset-4 flex items-center justify-center">
                    <SafeImage
                        src={imagen}
                        alt={nombre}
                        priority={prioridad}
                        fit="contain"
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                        className="w-full h-full object-contain object-center transition-transform duration-300"
                    />
                </div>

                <div className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-16px)] flex-wrap gap-1.5 sm:left-3 sm:top-3">
                    {esNuevo && <Badge variante="cobre">Nuevo</Badge>}
                    {permiteAlquiler && <Badge variante="marca">Alquiler</Badge>}
                </div>
            </div>

            {/* Datos */}
            <div className="flex flex-1 flex-col p-3.5 sm:p-5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted sm:text-[11px]">
                    {categoria}
                </p>

                <h3 className="mt-1 line-clamp-2 min-h-[2.5em] font-serif text-[15px] font-bold leading-snug text-charcoal transition-colors group-hover:text-brand sm:text-[18px]">
                    {nombre}
                </h3>

                <div className="mt-auto flex flex-col gap-2.5 pt-3.5 sm:flex-row sm:items-center sm:justify-between sm:pt-5">
                    <span className="text-[15px] font-bold leading-none text-charcoal sm:text-[18px]">
                        {formatearPrecio(precioVenta)}
                    </span>

                    <div onClick={(e) => e.stopPropagation()}>
                        <BotonAgregarTarjeta producto={producto} />
                    </div>
                </div>
            </div>
        </Link>
    );
}

