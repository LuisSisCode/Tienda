import { cn } from '@/web/lib/cn';

/** Columna de beneficio de la sección oscura: icono circular + título + descripción. */
export default function BeneficioCard({ icono: Icono, titulo, descripcion, className }) {
    return (
        <div className={cn('mx-auto flex max-w-sm flex-col items-center text-center', className)}>
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cobre-dark shadow-lg shadow-cobre-dark/20">
                {Icono && <Icono size={28} strokeWidth={2} className="text-white" aria-hidden="true" />}
            </span>

            <h3 className="mt-6 font-serif text-[22px] font-bold leading-snug text-white">
                {titulo}
            </h3>

            <p className="mt-3 text-[15px] leading-relaxed text-gray-400">
                {descripcion}
            </p>
        </div>
    );
}
