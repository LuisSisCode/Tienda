import React, { useEffect, useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, ChevronRight, X } from 'lucide-react';
import { getCatalogo } from '@/web/lib/api/catalogo';
import { getCategorias } from '@/web/lib/api/categorias';
import { normalizarCategorias } from '@/web/lib/mappers/categoria';
import { filtrarProductos } from '@/web/lib/catalogo';
import { crearSlug } from '@/web/lib/format';
import GrillaProductos from '@/web/components/catalogo/GrillaProductos';
import CategoriasDrawer from '@/web/components/catalogo/CategoriasDrawer';
import BuscadorPrendas from '@/web/components/catalogo/BuscadorPrendas';
import EstadoVacio from '@/web/components/catalogo/EstadoVacio';
import EstadoError from '@/web/components/ui/EstadoError';
import { SITE } from '@/web/config/site';

/**
 * Página Dedicada de Catálogo y Categorías (Estilo Bolivia Universo):
 * - Breadcrumb superior: INICIO > {CATEGORIA} ({COUNT})
 * - Buscador en tiempo real de prendas.
 * - Botón "FILTRAR" para abrir el drawer de selección de categorías.
 * - Grilla multi-fila de 4 columnas a ancho completo con tarjetas de producto 3:4.
 */
export default function CatalogoPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [drawerAbierto, setDrawerAbierto] = useState(false);

  const catParam = searchParams.get('cat') || '';
  const subParam = searchParams.get('sub') || '';
  const buscarParam = searchParams.get('buscar') || searchParams.get('q') || searchParams.get('search') || '';

  useEffect(() => {
    window.scrollTo(0, 0);
    Promise.allSettled([getCatalogo(), getCategorias()]).then(
      ([prodRes, catRes]) => {
        if (prodRes.status === 'fulfilled') {
          setProductos(prodRes.value || []);
        } else {
          setError(true);
        }

        if (catRes.status === 'fulfilled') {
          setCategorias(normalizarCategorias(catRes.value || []));
        }
        setCargando(false);
      }
    );
  }, []);

  // Encontrar la categoría y subcategoría activa para el título
  const categoriaActiva = useMemo(() => {
    if (!catParam) return null;
    const catSlugLimpio = crearSlug(catParam);
    const encontrada = (categorias || []).find((c) => {
      const cSlug = c.slug ? crearSlug(c.slug) : (c.nombre ? crearSlug(c.nombre) : '');
      return (
        cSlug === catSlugLimpio ||
        cSlug.includes(catSlugLimpio) ||
        catSlugLimpio.includes(cSlug)
      );
    });

    let nombre = encontrada
      ? encontrada.nombre
      : (catParam
          ? catParam.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
          : 'Catálogo');

    return {
      ...(encontrada || {}),
      nombre,
      slug: catParam,
    };
  }, [categorias, catParam]);

  useEffect(() => {
    const catNombre = categoriaActiva?.nombre;
    if (catNombre) {
      document.title = `${catNombre} | American Gianna - Gianna Moda`;
    } else {
      document.title = `Catálogo de Productos | American Gianna - Gianna Moda`;
    }
  }, [categoriaActiva]);

  const subcategoriaActiva = useMemo(() => {
    if (!subParam || !categoriaActiva?.subcategorias) return null;
    return (
      categoriaActiva.subcategorias.find(
        (s) => s.slug === subParam || (s.nombre && crearSlug(s.nombre) === subParam)
      ) || null
    );
  }, [categoriaActiva, subParam]);

  // Filtrar productos
  const productosFiltrados = useMemo(() => {
    return filtrarProductos(productos, {
      categoriaSlug: catParam,
      subcategoriaSlug: subParam,
      texto: buscarParam,
    });
  }, [productos, catParam, subParam, buscarParam]);

  const alSeleccionarCategoria = (nuevoSlug) => {
    const nuevosParams = new URLSearchParams(searchParams);
    if (nuevoSlug) {
      nuevosParams.set('cat', nuevoSlug);
    } else {
      nuevosParams.delete('cat');
    }
    nuevosParams.delete('sub');
    setSearchParams(nuevosParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const alSeleccionarSubcategoria = (nuevoSubSlug) => {
    const nuevosParams = new URLSearchParams(searchParams);
    if (nuevoSubSlug) {
      nuevosParams.set('sub', nuevoSubSlug);
    } else {
      nuevosParams.delete('sub');
    }
    setSearchParams(nuevosParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const alCambiarBusqueda = (nuevoTexto) => {
    const nuevosParams = new URLSearchParams(searchParams);
    if (nuevoTexto.trim()) {
      nuevosParams.set('buscar', nuevoTexto.trim());
    } else {
      nuevosParams.delete('buscar');
      nuevosParams.delete('q');
      nuevosParams.delete('search');
    }
    setSearchParams(nuevosParams);
  };

  const limpiarFiltros = () => {
    setSearchParams({});
  };

  const nombreEncabezado = subcategoriaActiva
    ? subcategoriaActiva.nombre
    : categoriaActiva
    ? categoriaActiva.nombre
    : buscarParam
    ? `Resultados para "${buscarParam}"`
    : 'Todas las prendas';

  useEffect(() => {
    document.title = `${nombreEncabezado} | ${SITE.nombre}`;
  }, [nombreEncabezado]);

  return (
    <>
      <title>{`${nombreEncabezado} | ${SITE.nombre}`}</title>
      <meta
        name="description"
        content={`Descubrí nuestra colección de ${nombreEncabezado} en ${SITE.nombre}.`}
      />

      <div className="w-full bg-surface min-h-[80vh] py-6 sm:py-10 font-sans">
        <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
          {/* Barra Superior: Breadcrumb (izquierda) --- FILTRAR (derecha) */}
          <div className="flex items-center justify-between border-b border-cobre/15 pb-4 mb-6">
            {/* Breadcrumb / Título */}
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm uppercase tracking-wider text-muted-strong font-medium">
              <Link
                to="/"
                className="hover:text-brand transition-colors text-muted-strong font-semibold"
              >
                INICIO
              </Link>
              <ChevronRight size={14} className="text-cobre" />
              <span className="text-charcoal font-bold">
                {nombreEncabezado} ({productosFiltrados.length})
              </span>
            </div>

            {/* Botón FILTRAR */}
            <button
              type="button"
              onClick={() => setDrawerAbierto(true)}
              className="flex items-center gap-2 text-xs sm:text-sm font-semibold uppercase tracking-wider text-charcoal hover:text-brand transition-colors cursor-pointer"
            >
              <span>FILTRAR</span>
              <SlidersHorizontal size={16} className="text-cobre-dark" />
            </button>
          </div>

          {/* Chips de Filtros Activos (si hay categoría, subcategoría o texto de búsqueda) */}
          {(catParam || subParam || buscarParam) && (
            <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-strong">Filtro aplicado:</span>
              {buscarParam && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 font-medium text-brand">
                  Búsqueda: "{buscarParam}"
                  <button
                    type="button"
                    onClick={() => alCambiarBusqueda('')}
                    className="hover:text-brand-dark cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {categoriaActiva && (
                <span className="inline-flex items-center gap-1 rounded-full bg-charcoal/10 px-3 py-1 font-medium text-charcoal">
                  {categoriaActiva.nombre}
                  <button
                    type="button"
                    onClick={() => alSeleccionarCategoria('')}
                    className="hover:text-brand cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {subcategoriaActiva && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 font-medium text-brand">
                  {subcategoriaActiva.nombre}
                  <button
                    type="button"
                    onClick={() => alSeleccionarSubcategoria('')}
                    className="hover:text-brand cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={limpiarFiltros}
                className="ml-2 font-semibold text-brand hover:underline cursor-pointer"
              >
                Limpiar todo
              </button>
            </div>
          )}

          {/* Estado de Carga */}
          {cargando ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <div className="h-8 w-8 rounded-full border-2 border-cobre border-t-transparent animate-spin" />
            </div>
          ) : error ? (
            <EstadoError
              titulo="Catálogo no disponible"
              mensaje="No pudimos conectar con el inventario de la tienda. Podés escribirnos directamente por WhatsApp."
              onReintentar={() => window.location.reload()}
            />
          ) : productosFiltrados.length > 0 ? (
            /* Grilla Multi-Fila de 4 Columnas */
            <GrillaProductos productos={productosFiltrados} />
          ) : (
            <EstadoVacio hayFiltros={Boolean(catParam || subParam || buscarParam)} onLimpiar={limpiarFiltros} />
          )}
        </div>

        {/* Drawer Deslizable de Categorías al hacer clic en FILTRAR */}
        <CategoriasDrawer
          abierto={drawerAbierto}
          onCerrar={() => setDrawerAbierto(false)}
          categorias={categorias}
          activa={catParam}
          subcategoriaActiva={subParam}
          onSeleccionarCategoria={alSeleccionarCategoria}
          onSeleccionarSubcategoria={alSeleccionarSubcategoria}
        />
      </div>
    </>
  );
}
