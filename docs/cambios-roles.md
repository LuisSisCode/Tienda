# Cambios de Acceso a Reportes y Costos por Rol

## Qué cambió
A partir de este despliegue, todos los reportes y exportaciones que exponen costos de adquisición (`precio_compra`), valoración de inventario al costo, márgenes o utilidad bruta/neta están restringidos estrictamente a los roles **Administrador** y **Encargado** (`ProductoPolicy::verCostos`), **incluso si otro rol tuviera asignado el permiso `Finanzas.puede_ver`**:

- `GET /api/admin/reportes/inventario`
- `GET /api/admin/reportes/rentabilidad`
- `GET /api/admin/reportes/v2/productos` (JSON, Excel y PDF)
- `GET /api/admin/reportes/v2/financiero` (JSON, Excel, CSV y PDF)

Cualquier otro rol (por ejemplo, **Vendedor**) recibirá `403 Forbidden` al consultar estos endpoints o sus exportaciones. El Dashboard general (`/api/admin/reportes/dashboard`) sigue accesible para todo el personal autenticado del panel sin exponer `precio_compra` ni costos.

---

## Aviso corto para usuarios afectados

> **Aviso de actualización del sistema:**
> Por política de confidencialidad de costos, a partir de hoy los reportes de **Productos / Inventario valorizado**, **Rentabilidad** y **Reporte Financiero (P&L)** —así como sus descargas en Excel y PDF— están habilitados únicamente para **Administrador** y **Encargado**. El resto de módulos de ventas, caja, alquileres y dashboard operativo siguen funcionando con normalidad.
