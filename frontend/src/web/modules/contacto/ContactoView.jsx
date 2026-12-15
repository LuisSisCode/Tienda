import ContactoEncabezado from './components/ContactoEncabezado';
import ContactoDatos from './components/ContactoDatos';
import ContactoAsesoria from './components/ContactoAsesoria';

export default function ContactoView() {
  return (
    <div id="contacto" className="scroll-mt-16 border-t border-cobre/15">
      <ContactoEncabezado />

      <section className="bg-surface-alt px-4 py-10 md:px-8 md:py-14">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-6 md:grid-cols-2">
          <ContactoDatos />
          <ContactoAsesoria />
        </div>
      </section>
    </div>
  );
}