import React from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { cn } from '@/web/lib/cn';

/**
 * Sidebar vertical de categorías para escritorio (desktop).
 * Diseño integrado sin cards ni sombras estilo Bolivia Universo.
 */
export default function CategoriasSidebar({
  categorias = [],
  activa = '',
  subcategoriaActiva = '',
  onSeleccionarCategoria,
  onSeleccionarSubcategoria,
  className = '',
}) {
  const totalTodos = (categorias || []).reduce((sum, c) => sum + (c.totalProductos || 0), 0);

  return (
    <aside className={cn('w-full border-r border-cobre/15 pr-6', className)}>
      {/* Label discreto en mayúsculas sin ícono */}
      <span className="block mb-4 font-sans text-xs font-bold uppercase tracking-wider text-muted">
        CATEGORÍAS
      </span>

      {/* Lista Principal de Categorías */}
      <nav aria-label="Navegación de categorías del catálogo">
        <ul className="space-y-1 font-sans text-sm">
          {/* Opción "Todas las prendas" */}
          <li>
            <button
              type="button"
              onClick={() => onSeleccionarCategoria('')}
              aria-pressed={!activa}
              className={cn(
                'group flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-medium transition-colors cursor-pointer',
                !activa
                  ? 'bg-surface-alt font-bold text-brand'
                  : 'text-charcoal hover:bg-surface-alt/70 hover:text-brand'
              )}
            >
              <span>Todas las prendas</span>
              <span
                className={cn(
                  'text-xs font-semibold transition-colors',
                  !activa ? 'text-brand' : 'text-muted group-hover:text-brand'
                )}
              >
                ({totalTodos})
              </span>
            </button>
          </li>

          {/* Categorías provenientes del backend */}
          {categorias.map((cat) => {
            const esActiva = activa === cat.slug;
            const tieneSubcategorias = cat.subcategorias && cat.subcategorias.length > 0;

            return (
              <li key={cat.slug || cat.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onSeleccionarCategoria(cat.slug)}
                  aria-pressed={esActiva}
                  className={cn(
                    'group flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-medium transition-colors cursor-pointer',
                    esActiva
                      ? 'bg-surface-alt font-bold text-brand'
                      : 'text-charcoal hover:bg-surface-alt/70 hover:text-brand'
                  )}
                >
                  <span className="truncate pr-2">{cat.nombre}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={cn(
                        'text-xs font-semibold transition-colors',
                        esActiva ? 'text-brand' : 'text-muted group-hover:text-brand'
                      )}
                    >
                      ({cat.totalProductos || 0})
                    </span>
                    {tieneSubcategorias && (
                      <ChevronRight
                        size={14}
                        className={cn(
                          'transition-transform duration-200',
                          esActiva ? 'rotate-90 text-brand' : 'text-muted group-hover:text-brand'
                        )}
                      />
                    )}
                  </div>
                </button>

                {/* Subcategorías anidadas cuando la categoría principal está activa */}
                {esActiva && tieneSubcategorias && (
                  <ul className="ml-3 mt-1 space-y-1 border-l-2 border-cobre/20 pl-2.5 py-1 animate-fade-in">
                    <li>
                      <button
                        type="button"
                        onClick={() => onSeleccionarSubcategoria('')}
                        className={cn(
                          'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          !subcategoriaActiva
                            ? 'font-bold text-brand'
                            : 'text-muted hover:text-charcoal'
                        )}
                      >
                        <span>Ver todas</span>
                        {!subcategoriaActiva && <Check size={12} className="text-brand" />}
                      </button>
                    </li>
                    {cat.subcategorias.map((sub) => {
                      const esSubActiva = subcategoriaActiva === sub.slug;
                      return (
                        <li key={sub.slug || sub.id}>
                          <button
                            type="button"
                            onClick={() => onSeleccionarSubcategoria(sub.slug)}
                            className={cn(
                              'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                              esSubActiva
                                ? 'font-bold text-brand bg-brand/5'
                                : 'text-muted hover:text-charcoal'
                            )}
                          >
                            <span className="truncate pr-1">{sub.nombre}</span>
                            <span className="text-[11px] opacity-75">
                              ({sub.totalProductos})
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

