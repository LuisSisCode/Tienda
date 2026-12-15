import { useEffect, useState } from 'react';
import Hero from './components/Hero';
import CategoriasBento from './components/CategoriasBento';
import Novedades from './components/Novedades';
import { getNovedades } from '@/web/lib/api/catalogo';
import { getCategorias } from '@/web/lib/api/categorias';
import { normalizarCategorias } from '@/web/lib/mappers/categoria';

export default function InicioView() {
  const [novedades, setNovedades] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [novedadesError, setNovedadesError] = useState(false);
  const [categoriasError, setCategoriasError] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      getNovedades(8),
      getCategorias({ limite: 4 }),
    ]).then(([novedadesResult, categoriasResult]) => {
      if (novedadesResult.status === 'fulfilled') {
        setNovedades(novedadesResult.value || []);
      } else {
        setNovedadesError(true);
      }

      if (categoriasResult.status === 'fulfilled') {
        setCategorias(normalizarCategorias(categoriasResult.value || []));
      } else {
        setCategoriasError(true);
      }
    });
  }, []);

  return (
    <>
      <Hero />
      <CategoriasBento categorias={categorias} error={categoriasError} />
      <Novedades productos={novedades} error={novedadesError} />
    </>
  );
}
