import { Link } from 'react-router-dom';
import SafeImage from '@/web/components/ui/SafeImage';
import { cn } from '@/web/lib/cn';
import { crearSlug } from '@/web/lib/format';

/**
 * Tarjeta individual para una categoría dentro de Bento Grid.
 */
export default function CategoriaCard({ categoria, className }) {
    if (!categoria) return null;

    const { nombre, totalProductos, foto, descripcion, slug } = categoria;
    const categoriaSlug = slug || crearSlug(nombre);
    const href = `/catalogo?cat=${encodeURIComponent(categoriaSlug)}`;

    return (
        <Link
            to={href}
            className={cn(
                'group relative flex flex-col justify-end overflow-hidden rounded-3xl border border-cobre/15 shadow-sm min-h-[220px]',
                'transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
                foto ? 'bg-surface' : 'bg-linear-to-br from-charcoal via-brand-dark to-charcoal',
                className
            )}
        >
            {/* Imagen de fondo (si existe) */}
            {foto && (
                <div className="absolute inset-0 z-0 bg-surface-alt">
                    <SafeImage
                        src={foto}
                        alt={nombre}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    {/* Degradado oscuro para que el texto resalte */}
                    <div className="absolute inset-0 bg-linear-to-t from-charcoal/80 via-charcoal/30 to-transparent transition-opacity duration-300 group-hover:from-charcoal/90" />
                </div>
            )}

            {/* En el caso de no haber foto, mostramos un sutil DressPlaceholder de fondo de forma intencional */}
            {!foto && (
                <div className="absolute inset-0 z-0 opacity-[0.04] flex items-center justify-center pointer-events-none select-none">
                    <div className="text-white scale-[3]">
                        <svg width="48" height="48" viewBox="0 0 64 64" fill="currentColor">
                            <path d="M32 6 C30 6 28.5 7.5 28.5 9.5 C28.5 11.2 29.8 12.5 31 14.5 L24 20 L27 32 L20 54 L44 54 L37 32 L40 20 L33 14.5 C34.2 12.5 35.5 11.2 35.5 9.5 C35.5 7.5 34 6 32 6 Z" />
                        </svg>
                    </div>
                </div>
            )}

            {/* Contenido (Textos) */}
            <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-end text-white">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white bg-charcoal/40 border border-white/15 backdrop-blur-md px-2.5 py-1 rounded-full w-fit mb-3">
                    {totalProductos} {totalProductos === 1 ? 'prenda' : 'prendas'}
                </span>
                
                <h3 className="font-serif text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                    {nombre}
                </h3>
                {descripcion && (
                    <p className="mt-2 text-xs font-sans text-surface-alt/90 line-clamp-2">
                        {descripcion}
                    </p>
                )}
            </div>
        </Link>
    );
}
