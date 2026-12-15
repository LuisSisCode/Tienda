import SectionHeader from '@/web/components/ui/SectionHeader';
import EstadoError from '@/web/components/ui/EstadoError';
import CategoriaCard from './CategoriaCard';
import { cn } from '@/web/lib/cn';

/**
 * Grid Bento de categorías (Colecciones).
 *
 * Muestra las categorías disponibles en un layout asimétrico elegante.
 */
export default function CategoriasBento({ categorias = [], error = false }) {
    return (
        <section
            aria-labelledby="titulo-colecciones"
            className="bg-surface py-20 lg:py-24"
        >
            <div className="mx-auto max-w-360 px-6 lg:px-12">
                <SectionHeader
                    titulo="Nuestras Colecciones"
                    subtitulo="Explorá nuestra variedad en fajas, ropa colombiana y brasilera, lencería, calzados y carteras."
                    alineacion="center"
                    className="mb-12"
                />

                {error ? (
                    <EstadoError
                        titulo="Colecciones no disponibles momentáneamente"
                        mensaje="No pudimos cargar las colecciones de la tienda. Podés consultar las prendas directamente por WhatsApp."
                    />
                ) : (
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-4 md:grid-rows-2 h-auto md:h-145">
                        {categorias.length > 0 ? (
                            categorias.map((categoria, indice) => {
                                // Definir clases de Bento Grid para cada una de las 4 categorías
                                let bentoClass = '';
                                if (indice === 0) {
                                    // Gran tarjeta izquierda
                                    bentoClass = 'md:col-span-2 md:row-span-2 min-h-[350px] md:min-h-full';
                                } else if (indice === 1) {
                                    // Tarjeta superior derecha (cubre 2 columnas)
                                    bentoClass = 'md:col-span-2 md:row-span-1 min-h-[220px] md:min-h-full';
                                } else {
                                    // Dos tarjetas inferiores derecha (cubren 1 columna cada una)
                                    bentoClass = 'md:col-span-1 md:row-span-1 min-h-[220px] md:min-h-full';
                                }

                                return (
                                    <CategoriaCard
                                        key={categoria.nombre}
                                        categoria={categoria}
                                        className={bentoClass}
                                    />
                                );
                            })
                        ) : (
                            // Skeletons
                            Array.from({ length: 4 }).map((_, indice) => {
                                let bentoClass = '';
                                if (indice === 0) {
                                    bentoClass = 'md:col-span-2 md:row-span-2 min-h-[350px] md:min-h-full';
                                } else if (indice === 1) {
                                    bentoClass = 'md:col-span-2 md:row-span-1 min-h-[220px] md:min-h-full';
                                } else {
                                    bentoClass = 'md:col-span-1 md:row-span-1 min-h-[220px] md:min-h-full';
                                }

                                return (
                                    <div
                                        key={indice}
                                        className={cn(
                                            'animate-pulse rounded-3xl bg-surface-alt border border-cobre/15',
                                            bentoClass
                                        )}
                                    />
                                );
                            })
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}

