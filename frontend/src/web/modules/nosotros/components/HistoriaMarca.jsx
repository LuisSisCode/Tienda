import DressPlaceholder from '@/web/components/ui/DressPlaceholder';
import { ASSETS } from '@/web/config/site';

export default function HistoriaMarca() {
  const foto = ASSETS?.nosotrosTienda;

  return (
    <section className="bg-surface px-6 pb-14">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-14">
        <div>
          <h2 className="mb-6 font-serif text-3xl font-bold text-charcoal md:text-4xl">
            ¿Quiénes somos?
          </h2>

          <p className="mb-4 font-sans text-base leading-relaxed text-muted-strong">
            Gianna Moda nace para acercarte la mejor moda brasilera y
            colombiana. Nos especializamos en fajas colombianas modeladoras, ropa
            de tendencia, lencería, calzados y carteras. Y para tus ocasiones
            especiales, contamos con vestidos de gala en venta y alquiler.
          </p>

          <p className="font-sans text-base leading-relaxed text-muted-strong">
            Ubicados en el corazón de Yapacaní, Santa Cruz, nos hemos convertido
            en un referente local para quienes buscan no solo comprar ropa, sino
            vivir una experiencia de estilo personalizada.
          </p>
        </div>

        <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-surface-alt border border-cobre/15 shadow-sm">
          {foto ? (
            <img
              src={foto}
              alt="Interior de la tienda Gianna Moda"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <DressPlaceholder className="h-full w-full" />
          )}
        </div>
      </div>
    </section>
  );
}
