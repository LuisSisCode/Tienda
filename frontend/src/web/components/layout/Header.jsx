import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import Logo from './Logo';
import HeaderMenuMovil from './HeaderMenuMovil';
import CarritoBoton from './CarritoBoton';
import { cn } from '@/web/lib/cn';

/**
 * Cabecera fija del sitio estilo Bolivia Universo.
 * - En la home (`/`) al estar al tope: Transparente sobre la imagen del Hero con logo e íconos en blanco.
 * - Al hacer scroll (> 60px) o en otras rutas: Transición suave a fondo sólido crema (`--color-surface`).
 */
export default function Header({ categorias = [] }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [query, setQuery] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);

  const esHome = pathname === '/';

  // Sincronizar query desde URL si existe
  useEffect(() => {
    const params = new URLSearchParams(search);
    const q = params.get('buscar') || params.get('q') || params.get('search') || '';
    if (q) {
      setQuery(q);
    }
  }, [search]);

  useEffect(() => {
    const alHacerScroll = () => {
      setIsScrolled(window.scrollY > 60);
    };

    alHacerScroll();
    window.addEventListener('scroll', alHacerScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', alHacerScroll);
    };
  }, []);

  const headerTransparente = esHome && !isScrolled && !buscadorAbierto;

  const cerrarMenu = useCallback(() => setMenuAbierto(false), []);

  const irAlInicio = (e) => {
    e.preventDefault();
    if (pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.history.pushState(null, '', '/');
    } else {
      navigate('/');
    }
  };

  const alternarBuscador = () => {
    setBuscadorAbierto((prev) => !prev);
  };

  const alManejarBusqueda = (val) => {
    setQuery(val);
    const valLimpio = val.trim();
    if (valLimpio) {
      if (pathname !== '/catalogo') {
        navigate(`/catalogo?buscar=${encodeURIComponent(valLimpio)}`);
      } else {
        navigate(`/catalogo?buscar=${encodeURIComponent(valLimpio)}`, { replace: true });
      }
    } else if (pathname === '/catalogo') {
      navigate('/catalogo', { replace: true });
    }
  };

  const alEnviarBusqueda = (e) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/catalogo?buscar=${encodeURIComponent(query.trim())}`);
    } else {
      navigate('/catalogo');
    }
  };

  const cerrarBuscador = () => {
    setBuscadorAbierto(false);
    setQuery('');
    if (pathname === '/catalogo') {
      navigate('/catalogo', { replace: true });
    }
  };

  return (
    <>
      <header
        className={cn(
          'fixed top-0 left-0 right-0 z-50 transition-all duration-300 ease-in-out',
          headerTransparente
            ? 'bg-gradient-to-b via-black/10 text-white border-b-0 border-transparent shadow-none'
            : 'bg-surface/95 backdrop-blur-md border-b border-cobre/15 shadow-xs text-charcoal'
        )}
      >
        <div className="relative mx-auto flex h-16 w-full items-center justify-between px-4 sm:px-8 lg:px-12 xl:px-16">
          {buscadorAbierto ? (
            /* ── Buscador Integrado en la Cabecera ───────────────────────────── */
            <form onSubmit={alEnviarBusqueda} className="w-full flex items-center gap-3 animate-fade-in">
              <Search size={22} className="text-muted shrink-0" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => alManejarBusqueda(e.target.value)}
                placeholder="Buscar prendas (ej. vestidos, fajas, ropa)..."
                className="w-full bg-transparent border-none text-sm sm:text-base text-charcoal placeholder:text-muted focus:outline-none font-sans [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-webkit-search-results-button]:hidden [&::-webkit-search-results-decoration]:hidden"
              />
              <button
                type="button"
                onClick={cerrarBuscador}
                aria-label="Cerrar buscador"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface-alt hover:text-charcoal cursor-pointer shrink-0 transition-colors"
              >
                <X size={20} />
              </button>
            </form>
          ) : (
            /* ── Contenido Normal de la Cabecera ─────────────────────────────── */
            <>
              {/* Izquierda: Botón Menú Hamburguesa */}
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setMenuAbierto(true)}
                  aria-label="Abrir menú principal"
                  aria-expanded={menuAbierto}
                  className={cn(
                    'flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    headerTransparente
                      ? 'text-white hover:bg-white/20 hover:text-white'
                      : 'text-charcoal hover:bg-surface-alt hover:text-brand'
                  )}
                >
                  <Menu size={30} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              {/* Centro: Logotipo centrado horizontalmente */}
              <div
                className={cn(
                  'absolute left-1/2 -translate-x-1/2 transition-all duration-300 ease-in-out',
                  headerTransparente
                    ? 'opacity-0 pointer-events-none scale-95'
                    : 'opacity-100 pointer-events-auto scale-100'
                )}
              >
                <Logo
                  uso="header"
                  variante="claro"
                  onClick={irAlInicio}
                  className="transition-transform hover:scale-[1.02] focus-visible:outline-none"
                />
              </div>

              {/* Derecha: Búsqueda + Carrito */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={alternarBuscador}
                  aria-label="Buscar productos en el catálogo"
                  className={cn(
                    'flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    headerTransparente
                      ? 'text-white hover:bg-white/20 hover:text-white'
                      : 'text-charcoal hover:bg-surface-alt hover:text-brand'
                  )}
                >
                  <Search size={30} strokeWidth={2} aria-hidden="true" />
                </button>

                <CarritoBoton
                  className={headerTransparente ? 'text-white hover:bg-white/20 hover:text-white' : ''}
                />
              </div>
            </>
          )}
        </div>
      </header>

      {/* Drawer Lateral Principal */}
      <HeaderMenuMovil
        abierto={menuAbierto}
        onCerrar={cerrarMenu}
        pathname={pathname}
        categorias={categorias}
      />
    </>
  );
}


