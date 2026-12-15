import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { crearSlug } from '@/web/lib/format';

/**
 * Mantiene los filtros del catálogo en la URL (?cat=&sub=&q=).
 */
export default function useFiltrosCatalogo() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();

    const rawCategoria = searchParams.get('cat') || searchParams.get('categoria') || '';
    const rawSubcategoria = searchParams.get('sub') || searchParams.get('subcategoria') || '';
    const categoria = rawCategoria ? crearSlug(rawCategoria) : '';
    const subcategoria = rawSubcategoria ? crearSlug(rawSubcategoria) : '';
    const texto = searchParams.get('q') || '';

    const actualizar = useCallback(
        (cambios) => {
            const siguientes = new URLSearchParams(searchParams.toString());

            for (const [clave, valor] of Object.entries(cambios)) {
                if (valor) siguientes.set(clave, valor);
                else siguientes.delete(clave);
            }

            setSearchParams(siguientes, { replace: true });
        },
        [searchParams, setSearchParams]
    );

    return {
        categoria,
        subcategoria,
        texto,
        hayFiltros: Boolean(categoria || subcategoria || texto),
        setCategoria: (slug) => actualizar({ cat: slug ? crearSlug(slug) : '', sub: '' }),
        setSubcategoria: (slug) => actualizar({ sub: slug ? crearSlug(slug) : '' }),
        setTexto: (valor) => actualizar({ q: valor }),
        limpiar: () => navigate(pathname, { replace: true }),
    };
}
