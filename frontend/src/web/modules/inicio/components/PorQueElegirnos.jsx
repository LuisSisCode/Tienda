
import { Star, MessageCircle, Gem } from 'lucide-react';
import { motion } from 'framer-motion';
import BeneficioCard from './BeneficioCard';

const BENEFICIOS = [
    {
        icono: Star,
        titulo: 'Calidad Premium',
        descripcion:
            'Seleccionamos cuidadosamente cada prenda para garantizar materiales y acabados de primera.',
    },
    {
        icono: MessageCircle,
        titulo: 'Atención Personalizada',
        descripcion:
            'Te asesoramos vía WhatsApp para que encuentres la talla y modelo perfectos para ti.',
    },
    {
        icono: Gem,
        titulo: 'Moda brasilera y colombiana',
        descripcion:
            'Traemos prendas y calzados seleccionados de Brasil y Colombia, con la calidad y variedad que buscás.',
    },
];

const contenedor = {
    oculto: {},
    visible: { transition: { staggerChildren: 0.12 } },
};

const item = {
    oculto: { opacity: 0, y: 24 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
    },
};

/**
 * Sección oscura con los diferenciales de la tienda.
 * El id sirve de ancla para el enlace "Nosotros" del navbar.
 */
export default function PorQueElegirnos() {
    return (
        <section
            id="por-que-elegirnos"
            aria-labelledby="titulo-por-que-elegirnos"
            className="relative overflow-hidden bg-charcoal-deep py-24 scroll-mt-16"
        >
            {/* Destellos oro rosa en las esquinas superiores */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                    background:
                        'radial-gradient(circle at 0% 0%, rgba(184,141,104,0.18), transparent 45%), radial-gradient(circle at 100% 0%, rgba(184,141,104,0.18), transparent 45%)',
                }}
            />

            <div className="relative mx-auto w-full px-4 sm:px-8 lg:px-12 xl:px-16">
                <h2
                    id="titulo-por-que-elegirnos"
                    className="text-center font-serif text-[32px] font-bold leading-tight tracking-tight text-white sm:text-[40px]"
                >
                    ¿Por qué elegir Gianna Moda?
                </h2>

                <motion.div
                    variants={contenedor}
                    initial="oculto"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.3 }}
                    className="mt-16 grid gap-12 md:grid-cols-3"
                >
                    {BENEFICIOS.map((beneficio) => (
                        <motion.div key={beneficio.titulo} variants={item}>
                            <BeneficioCard {...beneficio} />
                        </motion.div>
                    ))}
                </motion.div>
            </div>
        </section>
    );
}
