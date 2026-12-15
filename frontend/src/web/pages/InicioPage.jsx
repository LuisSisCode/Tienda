import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Hero from '@/web/modules/inicio/components/Hero';
import CatalogoSection from '@/web/components/catalogo/CatalogoSection';
import SeccionCategorias from '@/web/components/inicio/SeccionCategorias';
import SeccionFajas from '@/web/modules/inicio/components/SeccionFajas';
import SeccionColeccion from '@/web/components/inicio/SeccionColeccion';
import SeccionColeccionDinamica from '@/web/components/inicio/SeccionColeccionDinamica';
import { getCatalogo } from '@/web/lib/api/catalogo';
import { getCategorias } from '@/web/lib/api/categorias';
import { getColecciones } from '@/web/lib/api/contenido';
import { normalizarCategorias } from '@/web/lib/mappers/categoria';
import { SITE } from '@/web/config/site';

export default function InicioPage() {
  const location = useLocation();
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [colecciones, setColecciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = "American Gianna | Gianna Moda - Fajas Colombianas & Ropa Brasilera";
    Promise.allSettled([getCatalogo(), getCategorias(), getColecciones()]).then(
      ([productosResult, categoriasResult, coleccionesResult]) => {
        if (productosResult.status === 'fulfilled') {
          const rawProds = productosResult.value;
          const prods = Array.isArray(rawProds) ? rawProds : (Array.isArray(rawProds?.data) ? rawProds.data : []);
          setProductos(prods);
        } else {
          setError(true);
        }

        if (categoriasResult.status === 'fulfilled') {
          const rawCats = categoriasResult.value;
          const listCats = Array.isArray(rawCats) ? rawCats : (Array.isArray(rawCats?.data) ? rawCats.data : []);
          const cats = normalizarCategorias(listCats);
          setCategorias(cats);
        }

        if (coleccionesResult.status === 'fulfilled') {
          const rawCols = coleccionesResult.value;
          const cols = Array.isArray(rawCols) ? rawCols : (Array.isArray(rawCols?.data) ? rawCols.data : []);
          setColecciones(cols);
        }

        setCargando(false);
      }
    );
  }, []);

  // Restauración instantánea del scroll sin animación de desplazamiento visible
  useLayoutEffect(() => {
    if (cargando) return;

    if (location.hash) {
      const idElemento = location.hash.replace('#', '');
      const elemento = document.getElementById(idElemento);
      if (elemento) {
        elemento.scrollIntoView({ behavior: 'instant' });
      }
      return;
    }

    const scrollYGuardado = sessionStorage.getItem('gianna_inicio_scroll_y');
    const seccionGuardada = sessionStorage.getItem('gianna_inicio_scroll_section');

    if (scrollYGuardado) {
      const y = Number(scrollYGuardado);
      if (y > 0) {
        window.scrollTo({ top: y, behavior: 'instant' });
      }
      sessionStorage.removeItem('gianna_inicio_scroll_y');
      sessionStorage.removeItem('gianna_inicio_scroll_section');
    } else if (seccionGuardada) {
      const elemento = document.getElementById(seccionGuardada);
      if (elemento) {
        elemento.scrollIntoView({ behavior: 'instant' });
      }
      sessionStorage.removeItem('gianna_inicio_scroll_section');
    }
  }, [cargando, location.hash]);

  const listaColecciones = Array.isArray(colecciones)
    ? colecciones
    : (Array.isArray(colecciones?.data) ? colecciones.data : []);

  const coleccionesActivas = listaColecciones.filter((c) => c && c.activo !== false);

  // Separar la colección del sector Fajas de las demás colecciones editoriales
  const coleccionFajas = coleccionesActivas.find((c) => {
    const slug = (c?.categoria_slug || '').toLowerCase();
    const titulo = (c?.titulo || '').toLowerCase();
    return slug.includes('faja') || titulo.includes('faja');
  });

  const coleccionesEditoriales = coleccionesActivas.filter((c) => c !== coleccionFajas);

  return (
    <>
      <title>{`${SITE.nombre} — ${SITE.lema}`}</title>
      <meta name="description" content={SITE.descripcion} />
      {/* 1. Portada (Hero dinámico) */}
      <Hero />

      {/* 2. Novedades */}
      <CatalogoSection
        id="catalogo-section"
        productos={productos}
        categorias={categorias}
        cargando={cargando}
        error={error}
      />

      {/* 3. Sector Fajas (con sus 4 fotos destacadas o carrusel) */}
      <SeccionFajas
        id="seccion-fajas"
        coleccionFajas={coleccionFajas}
        productos={productos}
      />

      {/* 4. Categorías */}
      <SeccionCategorias
        id="seccion-categorias"
        categorias={categorias}
        productos={productos}
      />

      {/* 5. Colecciones (Diseño Editorial con 2 Fotos) */}
      {coleccionesEditoriales.length > 0 ? (
        coleccionesEditoriales.map((col, idx) => (
          <SeccionColeccionDinamica
            key={col.id_coleccion || idx}
            coleccion={col}
            productos={productos}
            id={`seccion-coleccion-${col.id_coleccion || idx}`}
          />
        ))
      ) : (
        <SeccionColeccion
          id="seccion-coleccion"
          productos={productos}
          categorias={categorias}
        />
      )}
    </>
  );
}
