export default function IdentidadMarca() {
  return (
    <section className="bg-surface px-4 pt-16 pb-12">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand font-serif text-2xl font-bold text-white shadow-md">
          G
        </div>

        <h2 className="mt-6 font-serif text-3xl font-semibold text-charcoal md:text-4xl">
          GIANNA
        </h2>

        <p className="mt-2 font-sans text-xs font-semibold tracking-[0.25em] text-muted uppercase md:text-sm">
          Moda y estilo desde Bolivia
        </p>

        <div className="mt-10 h-px w-16 bg-cobre/40" />
      </div>
    </section>
  );
}