
/**
 * Nivel hijo de la jerarquía: `categoria_inventarios.nombre` en la BD.
 * Solo aparece cuando hay una categoría principal seleccionada y esa categoría
 * tiene productos repartidos en más de una subcategoría.
 */
export default function FiltrosSubcategoria({ subcategorias, activa, onSeleccionar }) {
    if (!subcategorias?.length) return null;

    const totalTodos = subcategorias.reduce((sum, s) => sum + (s.totalProductos || 0), 0);
    const opciones = [
        { nombre: 'Todos', slug: '', totalProductos: totalTodos },
        ...subcategorias
    ];

    return (
        <nav aria-label="Subcategorías" className="mt-10 border-t border-gray-100 pt-8">
            <ul className="flex flex-wrap items-center justify-center gap-3">
                {opciones.map((opcion) => {
                    const seleccionada = (activa || '') === (opcion.slug || '');

                    return (
                        <li key={opcion.slug || 'todos'}>
                            <button
                                type="button"
                                onClick={() => onSeleccionar(opcion.slug)}
                                aria-pressed={seleccionada}
                                className={[
                                    'rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer',
                                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                                    seleccionada
                                        ? 'bg-brand text-white'
                                        : 'bg-surface-alt text-brand hover:bg-surface border border-cobre/30',
                                ].join(' ')}
                            >
                                {opcion.nombre} ({opcion.totalProductos})
                            </button>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
