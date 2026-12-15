
import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

export default function BuscadorPrendas({ valor, onCambio }) {
    const [local, setLocal] = useState(valor);

    // el callback cambia de identidad en cada render del padre; guardarlo en un
    // ref evita que el temporizador se reinicie y la búsqueda nunca dispare
    const callbackRef = useRef(onCambio);
    useEffect(() => {
        callbackRef.current = onCambio;
    });

    // sincroniza cuando el valor cambia desde afuera (botón atrás, "limpiar filtros")
    useEffect(() => {
        setLocal(valor);
    }, [valor]);

    useEffect(() => {
        if (local === valor) return undefined;
        const temporizador = setTimeout(() => callbackRef.current(local), 300);
        return () => clearTimeout(temporizador);
    }, [local, valor]);

    return (
        <div className="mx-auto mt-10 max-w-xl">
            <label htmlFor="buscar-prendas" className="sr-only">
                Buscar prendas
            </label>
            <div className="relative">
                <Search
                    className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                />
                <input
                    id="buscar-prendas"
                    type="search"
                    value={local}
                    onChange={(evento) => setLocal(evento.target.value)}
                    placeholder="Buscar prendas..."
                    className="w-full rounded-full border border-cobre/20 bg-surface-alt py-4 pl-14 pr-12 text-sm text-charcoal placeholder:text-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none"
                />
                {local && (
                    <button
                        type="button"
                        onClick={() => setLocal('')}
                        aria-label="Borrar búsqueda"
                        className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted transition-colors hover:bg-surface-alt hover:text-charcoal cursor-pointer"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span className="sr-only">Borrar búsqueda</span>
                    </button>
                )}
            </div>
        </div>
    );
}
