import React, { useEffect, useState } from 'react';
import { X, Plus, Minus, Layers } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/web/lib/cn';

/**
 * Drawer deslizable lateral para la selección de categorías en dispositivos móviles/tablets (< lg).
 * Adopta el patrón limpio con separadores de 0.5px y acordeón in-place (+/-).
 */
export default function CategoriasDrawer({
  abierto,
  onCerrar,
  categorias = [],
  activa = '',
  subcategoriaActiva = '',
  onSeleccionarCategoria,
  onSeleccionarSubcategoria,
}) {
  const [categoriaExpandida, setCategoriaExpandida] = useState(activa || null);

  useEffect(() => {
    if (activa) setCategoriaExpandida(activa);
  }, [activa]);

  // Listener para cerrar con tecla Escape y bloquear scroll del body
  useEffect(() => {
    if (!abierto) return;

    const alPresionarKey = (evento) => {
      if (evento.key === 'Escape') onCerrar();
    };

    document.addEventListener('keydown', alPresionarKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', alPresionarKey);
      document.body.style.overflow = '';
    };
  }, [abierto, onCerrar]);

  const seleccionarCat = (slug) => {
    onSeleccionarCategoria(slug);
    onCerrar();
  };

  const seleccionarSub = (slug) => {
    onSeleccionarSubcategoria(slug);
    onCerrar();
  };

  return (
    <AnimatePresence>
      {abierto && (
        <>
          {/* Backdrop u overlay oscuro */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCerrar}
            className="fixed inset-0 z-60 bg-charcoal/50 backdrop-blur-sm cursor-pointer"
            aria-hidden="true"
          />

          {/* Panel Lateral Deslizable desde la Izquierda */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Filtro de categorías"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.3 }}
            className="fixed left-0 top-0 z-70 flex h-full w-[90%] sm:w-[80%] max-w-sm flex-col bg-surface shadow-2xl font-sans"
          >
            {/* Header del Drawer */}
            <div className="flex items-center justify-between border-b border-cobre/15 px-6 py-4">
              <div className="flex items-center gap-2">
                <Layers size={19} className="text-brand" />
                <span className="font-serif text-lg font-bold text-charcoal">
                  Categorías
                </span>
              </div>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar categorías"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-charcoal transition-colors hover:bg-surface-alt hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>

            {/* Contenido / Lista de Categorías */}
            <nav aria-label="Categorías en móvil" className="flex-1 overflow-y-auto px-6 py-4">
              <ul className="divide-y divide-cobre/15 font-sans">
                {/* Opción "Todas las prendas" */}
                <li className="py-3.5">
                  <button
                    type="button"
                    onClick={() => seleccionarCat('')}
                    className={cn(
                      'flex w-full items-center justify-between text-left font-medium text-base transition-colors cursor-pointer',
                      !activa ? 'text-brand font-semibold' : 'text-charcoal hover:text-brand'
                    )}
                  >
                    <span>Todas las prendas</span>
                  </button>
                </li>

                {/* Categorías dinámicas */}
                {categorias.map((cat) => {
                  const esActiva = activa === cat.slug;
                  const tieneSub = cat.subcategorias && cat.subcategorias.length > 0;
                  const estaExpandida = categoriaExpandida === cat.slug;

                  return (
                    <li key={cat.slug || cat.id} className="py-3.5">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            if (tieneSub) {
                              setCategoriaExpandida(estaExpandida ? null : cat.slug);
                            } else {
                              seleccionarCat(cat.slug);
                            }
                          }}
                          className={cn(
                            'font-medium text-base transition-colors text-left flex-1 pr-2 truncate cursor-pointer',
                            esActiva ? 'text-brand font-semibold' : 'text-charcoal hover:text-brand'
                          )}
                        >
                          {cat.nombre}
                        </button>

                        {tieneSub && (
                          <button
                            type="button"
                            onClick={() => setCategoriaExpandida(estaExpandida ? null : cat.slug)}
                            className="p-1 text-charcoal hover:text-brand transition-colors cursor-pointer shrink-0"
                          >
                            {estaExpandida ? (
                              <Minus size={18} strokeWidth={1.75} />
                            ) : (
                              <Plus size={18} strokeWidth={1.75} />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Subcategorías desplegadas in-place */}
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
                              <li>
                                <button
                                  type="button"
                                  onClick={() => seleccionarCat(cat.slug)}
                                  className={cn(
                                    'block w-full text-left text-sm py-1 transition-colors cursor-pointer',
                                    esActiva && !subcategoriaActiva
                                      ? 'text-brand font-semibold'
                                      : 'text-muted-strong hover:text-brand'
                                  )}
                                >
                                  Ver todo en {cat.nombre}
                                </button>
                              </li>
                              {cat.subcategorias.map((sub) => {
                                const esSubActiva = subcategoriaActiva === sub.slug;
                                return (
                                  <li key={sub.slug || sub.id}>
                                    <button
                                      type="button"
                                      onClick={() => seleccionarSub(sub.slug)}
                                      className={cn(
                                        'block w-full text-left text-sm py-1 transition-colors cursor-pointer',
                                        esSubActiva
                                          ? 'text-brand font-semibold'
                                          : 'text-muted-strong hover:text-brand'
                                      )}
                                    >
                                      {sub.nombre}
                                    </button>
                                  </li>
                                );
                              })}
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

