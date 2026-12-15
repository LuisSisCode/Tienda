export default function EncabezadoCatalogo({ titulo, subtitulo }) {
    return (
        <header className="mx-auto max-w-2xl text-center">
            <h1 className="font-serif text-4xl font-bold tracking-tight text-charcoal md:text-5xl">
                {titulo}
            </h1>
            {subtitulo && (
                <p className="mt-4 text-base leading-relaxed text-muted-strong">
                    {subtitulo}
                </p>
            )}
        </header>
    );
}