
import { useMemo } from 'react';
import useFiltrosCatalogo from '@/web/hooks/useFiltrosCatalogo';
import { filtrarProductos, SUBTITULO_GENERAL } from '@/web/lib/catalogo';
import { crearSlug } from '@/web/lib/format';
import EncabezadoCatalogo from './EncabezadoCatalogo';
import BuscadorPrendas from './BuscadorPrendas';
import FiltrosCategoria from './FiltrosCategoria';
import FiltrosSubcategoria from './FiltrosSubcategoria';
import GrillaProductos from './GrillaProductos';
import EstadoVacio from './EstadoVacio';
import EstadoError from '@/web/components/ui/EstadoError';

export default function CatalogoView({ productos = [], categorias = [], error = false }) {
    const {
        categoria,
        subcategoria,
        texto,
        hayFiltros,
        setCategoria,
        setSubcategoria,
        setTexto,
        limpiar,
    } = useFiltrosCatalogo();

    const categoriaActiva = (categorias || []).find((item) => item.slug === categoria || (item.nombre && crearSlug(item.nombre) === categoria)) ?? null;

    const resultados = useMemo(
        () =>
            filtrarProductos(productos, {
                categoriaSlug: categoria,
                subcategoriaSlug: subcategoria,
                texto,
            }),
        [productos, categoria, subcategoria, texto]
    );

    const titulo = categoriaActiva ? categoriaActiva.nombre : 'Catálogo Completo';
    const subtitulo = (categoriaActiva && categoriaActiva.descripcion)
        ? categoriaActiva.descripcion
        : SUBTITULO_GENERAL;

    return (
        <main>
            {/* Bloque de filtros con fondo del tema */}
            <section className="bg-surface px-6 pb-14 pt-14 md:pt-20">
                <div className="mx-auto max-w-7xl">
                    <EncabezadoCatalogo titulo={titulo} subtitulo={subtitulo} />
                    <BuscadorPrendas valor={texto} onCambio={setTexto} />
                    <FiltrosCategoria
                        categorias={categorias}
                        activa={categoria}
                        onSeleccionar={setCategoria}
                    />
                    <FiltrosSubcategoria
                        subcategorias={categoriaActiva?.subcategorias}
                        activa={subcategoria}
                        onSeleccionar={setSubcategoria}
                    />
                </div>
            </section>

            {/* Bloque de resultados */}
            <section className="bg-surface-alt px-4 sm:px-6 pt-8 pb-24 lg:pb-32">
                <div className="mx-auto max-w-7xl">
                    {!error && (
                        <p className="mb-8 text-sm text-muted" role="status" aria-live="polite">
                            {resultados.length === 1
                                ? 'Mostrando 1 producto'
                                : `Mostrando ${resultados.length} productos`}
                        </p>
                    )}

                    {error ? (
                        <EstadoError
                            titulo="Catálogo no disponible momentáneamente"
                            mensaje="No pudimos conectar con el catálogo de la tienda. Podés reintentar o escribirnos directamente por WhatsApp para consultar las prendas disponibles."
                            onReintentar={() => window.location.reload()}
                        />
                    ) : resultados.length > 0 ? (
                        <GrillaProductos productos={resultados} />
                    ) : (
                        <EstadoVacio hayFiltros={hayFiltros} onLimpiar={limpiar} />
                    )}
                </div>
            </section>
        </main>
    );
}
