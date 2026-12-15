import NosotrosHero from './components/NosotrosHero';
import IdentidadMarca from './components/IdentidadMarca';
import HistoriaMarca from './components/HistoriaMarca';
import FilosofiaMarca from './components/FilosofiaMarca';

export default function NosotrosView() {
  return (
    <div id="nosotros" className="scroll-mt-16">
      <NosotrosHero />
      <IdentidadMarca />
      <HistoriaMarca />
      <FilosofiaMarca />
    </div>
  );
}