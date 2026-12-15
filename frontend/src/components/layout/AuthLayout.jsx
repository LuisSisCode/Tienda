import React from 'react';

const AuthLayout = ({ children }) => {
  // Este layout solo pasa los hijos sin modificar la estructura,
  // ya que LoginPage ya maneja su propio contenedor a pantalla completa.
  return <>{children}</>;
};

export default AuthLayout;