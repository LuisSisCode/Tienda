import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Plus, Minus } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from './Logo';
import { cn } from '@/web/lib/cn';

/**
 * Drawer principal de navegación deslizable estilo limpio (Panel único angosto 360px):
 * - Panel angosto sin imágenes decorativas ni columnas secundarias.
 * - Lista vertical limpia con separadores de 0.5px e ícono acordeón (+/-) in-place.
 * - Fondo sólido --color-surface con overlay oscuro de cierre al hacer clic fuera.
 */
export default function HeaderMenuMovil({ abierto, onCerrar, pathname, categorias = [] }) {
  const navigate = useNavigate();
  const [categoriaExpandida, setCategoriaExpandida] = useState(null);

  // Cierra al cambiar de ruta
  useEffect(() => {
    onCerrar();
  }, [pathname, onCerrar]);

  // Bloqueo de scroll del body y escape key
  useEffect(() => {
    if (!abierto) return;

    const alPresionar = (evento) => {
      if (evento.key === 'Escape') onCerrar();
    };

    document.addEventListener('keydown', alPresionar);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', alPresionar);
      document.body.style.overflow = '';
    };
  }, [abierto, onCerrar]);

  const irAInicio = (e) => {
    onCerrar();
    if (pathname === '/') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navegarACatalogo = (e, catSlug = '', subSlug = '') => {
    onCerrar();
    let url = '/catalogo';
    if (catSlug && subSlug) {
      url = `/catalogo?cat=${encodeURIComponent(catSlug)}&sub=${encodeURIComponent(subSlug)}`;
    } else if (catSlug) {
      url = `/catalogo?cat=${encodeURIComponent(catSlug)}`;
    }
    navigate(url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navegarAHash = (e, hash) => {
    onCerrar();
    if (pathname === '/') {
      e.preventDefault();
      setTimeout(() => {
        const elemento = document.getElementById(hash);
        if (elemento) {
          elemento.scrollIntoView({ behavior: 'smooth' });
          window.history.pushState(null, '', `/#${hash}`);
        }
      }, 100);
    }
  };

  return (
    <AnimatePresence>
      {abierto && (
        <>
          {/* Fondo / Backdrop Overlay (cierra el drawer al hacer clic fuera) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCerrar}
            className="fixed inset-0 z-60 bg-charcoal/50 backdrop-blur-xs cursor-pointer"
            aria-hidden="true"
          />

          {/* Panel Lateral Deslizable Angosto (max-w-[360px]) */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Menú principal de navegación"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.3 }}
            className="fixed left-0 top-0 z-70 flex h-full w-[85vw] max-w-[360px] flex-col bg-surface shadow-2xl overflow-hidden font-sans border-r border-cobre/15"
          >
            {/* Header del Drawer */}
            <div className="flex items-center justify-between border-b border-cobre/15 px-6 py-4 bg-surface shrink-0">
              <Logo uso="compacto" />
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar menú"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-charcoal transition-colors hover:bg-surface-alt hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>

            {/* Contenido: Lista Única de Categorías */}
            <nav aria-label="Navegación de categorías" className="flex-1 overflow-y-auto px-6 py-4">
              <ul className="divide-y divide-cobre/15 font-sans">
                {/* Ítem 0: Inicio */}
                <li className="py-3.5">
                  <Link
                    to="/"
                    onClick={irAInicio}
                    className={cn(
                      'flex w-full items-center justify-between font-medium text-base sm:text-[17px] transition-colors',
                      pathname === '/' ? 'text-brand font-semibold' : 'text-charcoal hover:text-brand'
                    )}
                  >
                    <span>Inicio</span>
                  </Link>
                </li>

                {/* Ítem 1: Todas las prendas */}
                <li className="py-3.5">
                  <Link
                    to="/catalogo"
                    onClick={onCerrar}
                    className={cn(
                      'flex w-full items-center justify-between font-medium text-base sm:text-[17px] transition-colors',
                      pathname === '/catalogo' && !window.location.search
                        ? 'text-brand font-semibold'
                        : 'text-charcoal hover:text-brand'
                    )}
                  >
                    <span>Todas las prendas</span>
                  </Link>
                </li>

                {/* Categorías dinámicas con acordeón in-place */}
                {categorias.map((cat) => {
                  const tieneSub = cat.subcategorias && cat.subcategorias.length > 0;
                  const estaExpandida = categoriaExpandida === cat.slug;

                  return (
                    <li key={cat.slug || cat.id} className="py-3.5">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={(e) => {
                            if (tieneSub) {
                              setCategoriaExpandida(estaExpandida ? null : cat.slug);
                            } else {
                              navegarACatalogo(e, cat.slug, '');
                            }
                          }}
                          className="font-medium text-charcoal text-base sm:text-[17px] hover:text-brand transition-colors flex-1 text-left pr-2 truncate cursor-pointer"
                        >
                          {cat.nombre}
                        </button>

                        {tieneSub && (
                          <button
                            type="button"
                            onClick={() => setCategoriaExpandida(estaExpandida ? null : cat.slug)}
                            aria-label={`Expandir ${cat.nombre}`}
                            className="p-1 text-charcoal hover:text-brand transition-colors cursor-pointer shrink-0"
                          >
                            {estaExpandida ? (
                              <Minus size={19} strokeWidth={1.75} />
                            ) : (
                              <Plus size={19} strokeWidth={1.75} />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Acordeón de Subcategorías despliega in-place */}
                      {tieneSub && (
                        <AnimatePresence>
                          {estaExpandida && (
                            <motion.ul
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.25 }}
                              className="overflow-hidden pl-4 mt-2.5 space-y-2 border-l border-cobre/30"
                            >
                              {cat.subcategorias.map((sub) => (
                                <li key={sub.slug || sub.id}>
                                  <button
                                    type="button"
                                    onClick={(e) => navegarACatalogo(e, cat.slug, sub.slug)}
                                    className="block text-sm text-muted-strong hover:text-brand py-1 transition-colors text-left w-full cursor-pointer"
                                  >
                                    {sub.nombre}
                                  </button>
                                </li>
                              ))}
                            </motion.ul>
                          )}
                        </AnimatePresence>
                      )}
                    </li>
                  );
                })}

              </ul>
            </nav>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}



