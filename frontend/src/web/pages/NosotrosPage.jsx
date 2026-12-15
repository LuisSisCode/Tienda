import { Navigate, useLocation } from 'react-router-dom';

/**
 * Redirección de compatibilidad para la antigua ruta /nosotros.
 */
export default function NosotrosPage() {
  const location = useLocation();

  return (
    <Navigate
      to={{
        pathname: '/',
        hash: '#nosotros',
        search: location.search,
      }}
      replace
    />
  );
}

