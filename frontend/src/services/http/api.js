import auth from '../modules/auth.service';
import dashboard from '../modules/dashboard.service';
import inventario from '../modules/inventario.service';
import ventas from '../modules/ventas.service';
import alquileres from '../modules/alquileres.service';
import clientes from '../modules/clientes.service';
import finanzas from '../modules/finanzas.service';
import reportes from '../modules/reportes.service';
import configuracion from '../modules/configuracion.service';
import auditoria from '../modules/auditoria.service';
import aprobaciones from '../modules/aprobaciones.service';
import notificaciones from '../modules/notificaciones.service';

/**
 * Capa de Servicios Modular API para "American Gianna"
 * Centraliza y estructura el acceso a todos los módulos del backend Laravel.
 */
const api = {
  auth,
  dashboard,
  inventario,
  ventas,
  alquileres,
  clientes,
  finanzas,
  reportes,
  configuracion,
  hardware: configuracion.hardware,
  auditoria,
  aprobaciones,
  notificaciones,
};

export default api;
export {
  auth,
  dashboard,
  inventario,
  ventas,
  alquileres,
  clientes,
  finanzas,
  reportes,
  configuracion,
  auditoria,
  aprobaciones,
  notificaciones,
};
