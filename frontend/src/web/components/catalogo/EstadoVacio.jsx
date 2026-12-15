import { SearchX, PackageOpen } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

export default function EstadoVacio({ hayFiltros, onLimpiar }) {
    const [searchParams] = useSearchParams();
    const cat = searchParams.get('cat');
    const sub = searchParams.get('sub');
    const q = searchParams.get('buscar') || searchParams.get('q') || searchParams.get('search');

    const Icono = hayFiltros ? SearchX : PackageOpen;

    let titulo = 'El catálogo todavía no tiene prendas';
    let descripcion = 'Estamos cargando la colección. Escribinos por WhatsApp y te mostramos lo que tenemos disponible.';

    if (hayFiltros) {
        if (q) {
            titulo = `No encontramos resultados para "${q}"`;
            descripcion = 'Probá con términos más generales o verificá la ortografía.';
        } else if (cat || sub) {
            titulo = 'Esta categoría no tiene prendas disponibles';
            descripcion = 'Pronto subiremos nuevos productos aquí. Intentá con otra categoría.';
        } else {
            titulo = 'No encontramos prendas con esos filtros';
            descripcion = 'Prueba limpiando o cambiando los filtros seleccionados.';
        }
    }

    return (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-surface border border-cobre/15 px-6 py-20 text-center shadow-sm">
            <Icono className="h-10 w-10 text-cobre/40" strokeWidth={1.25} aria-hidden="true" />

            <h2 className="font-serif mt-5 text-xl font-bold text-charcoal">
                {titulo}
            </h2>

            <p className="mt-2 max-w-sm text-sm text-muted">
                {descripcion}
            </p>

            {hayFiltros && (
                <button
                    type="button"
                    onClick={onLimpiar}
                    className="mt-6 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand cursor-pointer"
                >
                    Ver todo el catálogo
                </button>
            )}
        </div>
    );
}
