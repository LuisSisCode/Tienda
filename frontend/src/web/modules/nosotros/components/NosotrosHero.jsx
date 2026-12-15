import { ASSETS } from '@/web/config/site';

export default function NosotrosHero() {
  const fondo = ASSETS?.nosotrosHero;

  return (
    <section className="relative h-85 w-full overflow-hidden md:h-105">
      {fondo ? (
        <img
          src={fondo}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-linear-to-br from-charcoal-deep via-brand-dark to-charcoal" />
      )}

      <div className="absolute inset-0 bg-black/60" />

      <div className="relative flex h-full flex-col items-center justify-center px-4 text-center">
        <p className="font-script text-4xl leading-none text-cobre md:text-5xl">
          Nuestra Historia
        </p>
        <h1 className="mt-2 font-serif text-4xl font-bold tracking-wide text-white md:text-6xl">
          Sobre Nosotros
        </h1>
      </div>
    </section>
  );
}
