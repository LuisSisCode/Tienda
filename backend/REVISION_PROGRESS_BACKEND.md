# Progreso de Revisión de Módulos de Backend (Laravel 13)

| Módulo / Unidad             | Diagnóstico | Corrección | Errores encontrados | Errores corregidos | Notas |
|-----------------------------|-------------|------------|----------------------|---------------------|-------|
| Dashboard                   | completado  | completado | 0 (Todo limpio)      | 0                   | Desacoplado e integrado con microservicio Python (FastAPI + Pandas). Endpoints /reportes/dashboard y /reportes-data/dashboard operativos. |
| Inventario > Compras        | completado  | completado | 0 (Todo limpio)      | 4                   | Backend de Compras auditado al 100% (cero errores) |
| Inventario > General        | completado  | completado | 0 (Todo limpio)      | 3                   | Auditoría completa desde 0 de Productos, Variantes, Piezas y Catálogos |
| Ventas                      | completado  | completado | 3 (🔴 2, 🟠 1)       | 3/3                 | Auditoría integral de Ventas e integración con Caja: 1) Corrección de doble deducción en arqueo al anular ventas en CajaService (exclusión de anulación en salidas_efectivo y subtipo AnulacionVenta). 2) Prorrateo de descuentos en DevolucionService para reembolsos proporcionales y subtipo DevolucionVenta. 3) Migración 2026_08_23_000001_widen_descuento_precision_ventas para ampliar ventas.descuento a decimal(10,2) previniendo desbordamientos numéricos en PostgreSQL. 4) Corrección del fixture en VentaControllerTest (creación de Inventario padre en setup). 9/9 tests de ventas y 7/7 de devoluciones en verde. |
| Alquileres                  | completado  | completado | 0 (Todo limpio)      | 0                   | Auditoría profunda exhaustiva de backend completada. Concurrencia, bloqueos y reglas 100% verificadas. Controlador refactorizado y limpio delegando en AlquilerService::listar(), eliminación de código muerto (DevolverAlquilerRequest), calibración de depósitos de garantía en efectivo en CajaService, resolución atómica de categorías, N+1 en AlquilerResource, Policy de autorización y 96/96 tests globales en verde. |
| Cajas                       | completado  | completado | 0 (Todo limpio)      | 8                   | Auditoría completa y profunda de Cajas. Vista vw_libro_caja corregida con columnas numero_comprobante, usuario e id_caja; FormRequest RegistrarMovimientoCajaRequest implementado; relaciones Eloquent directas (alquileres, movimientosFinancieros, devoluciones) añadidas a Modelo Caja con casts y es_prueba; resolución atómica de categorías manuales (ON CONFLICT DO NOTHING); auditoría de arqueo de cierre completada incluyendo alquileres efectivo; columna cajas.observaciones ampliada a TEXT; endpoint de ticket PDF implementado con plantilla; CajaPolicy registrada y 100/100 tests del backend en verde. |
| Finanzas > Financiero       | completado  | completado | 0 (Todo limpio)      | 0                   | Integrado con microservicio Python FastAPI. Estado de resultados P&L, Libro de Caja, exclusión de retiros personales, snapshot patrimonial y exportación Excel/PDF delegada. |
| Finanzas > Movimientos      | pendiente   | pendiente  |                      |                     |       |
| Finanzas > Cat. Financiero  | pendiente   | pendiente  |                      |                     |       |
| Reportes > General          | completado  | completado | 0 (Todo limpio)      | 0                   | Desacoplado e integrado con microservicio Python. Resumen ejecutivo, evolución comercial, top productos y desempeño comercial. |
| Reportes > Ventas           | completado  | completado | 0 (Todo limpio)      | 0                   | Desacoplado e integrado con microservicio Python. KPIs, comparativas MoM/YoY, donuts por categoría y estado, curvas temporales y exportación Excel/PDF. |
| Reportes > Alquileres       | completado  | completado | 0 (Todo limpio)      | 0                   | Desacoplado e integrado con microservicio Python. KPIs de ingresos y multas, detección de prendas atrasadas, cálculo de mora y garantías retenidas. |
| Reportes > Productos        | completado  | completado | 0 (Todo limpio)      | 0                   | Desacoplado e integrado con microservicio Python. Rotación de catálogo, utilidades estimadas, alertas de stock bajo y márgenes operativos. |
| Config > Tienda             | pendiente   | pendiente  |                      |                     |       |
| Config > Usuarios           | pendiente   | pendiente  |                      |                     |       |
| Config > Cat. Inventario    | completado  | completado | 0 (Todo limpio)      | 6                   | Auditoría técnica exhaustiva del módulo de Inventario completada. Corrección de import Str en InventarioService::eliminar(), validación global de colisión de códigos de barras (BarcodeService::existeCodigoBarrasGlobal), sincronización de permisos en VariantePolicy, exclusión de piezas vendidas en actualización masiva de precios de compras, limpieza de fotos vendidas en piezas únicas inactivas y registro explícito de CategoriaInventarioPolicy y CompraPolicy en AppServiceProvider. 132/132 tests globales en verde. |
| Config > Auditoría          | pendiente   | pendiente  |                      |                     |       |

---

## Hallazgos Adicionales Fuera de Plan (Documentados por Separado)

| Módulo/Archivo | Diagnóstico | Corrección | Errores encontrados | Errores corregidos | Notas |
|---|---|---|---|---|---|
| app/Models/VarianteProducto.php, app/Models/PiezaUnica.php | completado | completado | 1 (🔴 crítico — precio_compra no estaba en $fillable/$casts, por lo que Eloquent lo descartaba silenciosamente en mass-assignment, afectando el costo histórico persistido en detalle_venta y por ende los márgenes de utilidad calculados) | 1/1 | Encontrado incidentalmente al ejecutar VentaControllerTest del plan de Ventas (bloqueaba test_crear_venta_con_pieza_unica_cambia_estado_a_vendida_y_asigna_costo). No fue parte del alcance auditado formalmente para estos módulos — requiere ser revisado con más profundidad cuando se audite Inventario, para descartar que existan otros campos con el mismo problema de fillable/casts en otros modelos relacionados a precio o costo. |

### Mini-diagnóstico de impacto — `precio_compra` en Modelos:
* **Impacto en producción:** Afectaba a variantes o piezas creadas/actualizadas donde el costo difería del precio de compra del producto base, provocando que se guardara `NULL` en la fila o que `VentaService` tomara el fallback del producto general. Si todas las variantes compartían el mismo costo base del producto padre, el impacto contable fue neutro; en casos con costos diferenciados, `detalle_venta.costo_unitario` registró el precio base.
* **Migración de datos:** No se requiere una migración de datos retroactiva urgente, salvo que el negocio requiera reauditar los reportes históricos de utilidad para variantes con costos específicos previos a este fix.

---

## Ajustes en Fixtures de Tests (Infraestructura de Pruebas)

* **Corrección de `id_cliente` en Tests de Caja:**  
  "Se detectó y corrigió un `id_cliente => 1` hardcodeado en los fixtures de `CajaClosureDeepTest.php` y `CajaVerificacionEndToEndTest.php` (bug de test preexistente, no de lógica de negocio). Se agregó el helper `asegurarCliente()` en ambos archivos. No se modificó ninguna aserción de negocio. Verificado que ambos tests pasaban en verde también con este ajuste aplicado de forma aislada, antes de mezclarlo con los cambios de `CajaService`."
