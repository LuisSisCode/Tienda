import { Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import Header from '@/web/components/layout/Header';
import Footer from '@/web/components/layout/Footer';
import GlobalWidgets from '@/web/components/layout/GlobalWidgets';
import { ConfiguracionProvider } from '@/web/components/providers/ConfiguracionProvider';
import { getConfiguracion } from '@/web/lib/api/configuracion';
import { getCategorias } from '@/web/lib/api/categorias';
import { normalizarCategorias } from '@/web/lib/mappers/categoria';
import { cn } from '@/web/lib/cn';

/**
 * Layout raíz del sitio público.
 */
export default function WebLayout() {
  const { pathname } = useLocation();
  const [configuracion, setConfiguracion] = useState({});
  const [categorias, setCategorias] = useState([]);

  useEffect(() => {
    getConfiguracion().then(setConfiguracion);
    getCategorias().then((catList) => {
      setCategorias(normalizarCategorias(catList || []));
    });
  }, []);

  const esHome = pathname === '/';

  return (
    <ConfiguracionProvider valor={configuracion}>
      <div className="min-h-screen flex flex-col" style={{ fontFamily: 'var(--font-sans)', backgroundColor: 'var(--color-surface)', color: 'var(--color-charcoal)' }}>
        <Header categorias={categorias} />
        <main className={cn("grow", !esHome && "pt-16")}>
          <Outlet />
        </main>
        <Footer />
        <GlobalWidgets />
      </div>
    </ConfiguracionProvider>
  );
}


