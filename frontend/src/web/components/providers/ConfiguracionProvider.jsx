
import React, { createContext, useContext } from 'react';

const ConfiguracionContext = createContext({});

export function ConfiguracionProvider({ children, valor }) {
  const config = valor || {};
  return (
    <ConfiguracionContext.Provider value={config}>
      {children}
    </ConfiguracionContext.Provider>
  );
}

export function useConfiguracion() {
  return useContext(ConfiguracionContext);
}

