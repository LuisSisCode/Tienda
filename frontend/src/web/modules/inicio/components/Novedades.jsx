import SectionHeader from '@/web/components/ui/SectionHeader';
import EstadoError from '@/web/components/ui/EstadoError';
import ProductoCard from '@/web/components/producto/ProductoCard';
import ProductoCardSkeleton from '@/web/components/producto/ProductoCardSkeleton';

const CANTIDAD = 4;

/**
 * Últimas prendas en llegar.
 */
export default function Novedades({ productos = [], error = false }) {
    return (
        <section
            aria-labelledby="titulo-novedades"
            className="bg-surface pt-16 pb-24 lg:pt-24 lg:pb-32"
        >
            <div className="mx-auto max-w-360 px-4 sm:px-6 lg:px-12">
                <SectionHeader
                    titulo="Novedades"
                    subtitulo="Lo último en llegar a la tienda."
                    accion={{ texto: 'Ver todo el catálogo', href: '/catalogo' }}
                />

                {error ? (
                    <EstadoError
                        titulo="Novedades no disponibles momentáneamente"
                        mensaje="Estamos actualizando nuestras últimas prendas. Podés explorar el catálogo completo o escribirnos por WhatsApp."
                    />
                ) : (
                    <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                        {productos.length > 0
                            ? productos.map((producto, indice) => (
                                <ProductoCard
                                    key={producto.id}
                                    producto={producto}
                                    prioridad={indice < 2}
                                />
                            ))
                            : Array.from({ length: CANTIDAD }).map((_, indice) => (
                                <ProductoCardSkeleton key={indice} />
                            ))}
                    </div>
                )}
            </div>
        </section>
    );
}
