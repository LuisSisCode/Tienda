
/** Nivel superior de la jerarquía: `inventarios.nombre` en la BD. */
export default function FiltrosCategoria({ categorias = [], activa = '', onSeleccionar }) {
    const totalTodos = (categorias || []).reduce((sum, c) => sum + (c.totalProductos || 0), 0);
    const opciones = [
        { nombre: 'Todas', slug: '', totalProductos: totalTodos },
        ...(categorias || [])
    ];

    return (
        <nav aria-label="Categorías" className="mt-8">
            <ul className="flex flex-wrap items-center justify-center gap-3">
                {opciones.map((opcion) => {
                    const seleccionada = (activa || '') === (opcion.slug || '');

                    return (
                        <li key={opcion.slug || 'todas'}>
                            <button
                                type="button"
                                onClick={() => onSeleccionar(opcion.slug)}
                                aria-pressed={seleccionada}
                                className={[
                                    'rounded-full border px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                                    seleccionada
                                        ? 'border-brand bg-brand text-white'
                                        : 'border-cobre/20 bg-surface text-charcoal hover:border-cobre-dark hover:bg-surface-alt',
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
