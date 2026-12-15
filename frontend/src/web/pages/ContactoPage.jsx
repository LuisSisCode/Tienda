import { Navigate, useLocation } from 'react-router-dom';

/**
 * Redirección de compatibilidad para la antigua ruta /contacto.
 */
export default function ContactoPage() {
  const location = useLocation();

  return (
    <Navigate
      to={{
        pathname: '/',
        hash: '#contacto',
        search: location.search,
      }}
      replace
    />
  );
}

