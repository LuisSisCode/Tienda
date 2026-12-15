// Cache global en memoria para no repetir peticiones a /configuraciones en cada ticket
let cachedTiendaConfig = null;

export const getCachedTiendaConfig = () => cachedTiendaConfig;

export const setCachedTiendaConfig = (config) => {
  cachedTiendaConfig = config;
};

export const invalidateTicketConfigCache = () => {
  cachedTiendaConfig = null;
};
