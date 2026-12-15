# Referencia: Matriz de Severidad y Formato del Reporte de Auditoría Web

Esta referencia estandariza la clasificación del impacto de los hallazgos y define la estructura uniforme que debe tener cualquier informe de auditoría web.

---

## 1. Niveles de Severidad

| Nivel | Definición | Ejemplos |
|---|---|---|
| 🔴 **CRÍTICO** | Bloquea totalmente la compra o rompe la aplicación. Pérdida directa de ventas. | Botón de checkout no responde; cálculo erróneo del total; enlace de WhatsApp roto o malformado; crash de React en carga de producto. |
| 🟠 **ALTO** | Funcionalidad principal rota o grave degradación de UX en un escenario clave. | Selector de tallas no actualiza el precio/código; filtros del catálogo devuelven lista vacía por bug de mapping; desborde horizontal severo en móviles. |
| 🟡 **MEDIO** | Inconsistencia funcional o visual no bloqueante pero notable. | Inconsistencia en colores de marca (fondos blancos deslumbrantes); falta de scroll restoration; campos sin validación de formato; enlaces rotos en el footer. |
| 🔵 **BAJO** | Detalles menores de pulido, accesibilidad o micro-interacciones. | Falta `aria-label` en botón de cerrar; títulos de página no descriptivos; falta de estado hover o cursor-pointer en elemento clickeable. |
| 💡 **MEJORA** | Oportunidades de optimización visual, rendimiento o UX sugeridas. | Añadir lazy loading a carruseles; mejorar feedback visual al agregar al carrito; optimizar aspect ratios de imágenes. |

---

## 2. Formato Estándar del Informe de Auditoría

Todo informe generado por la skill debe seguir estrictamente esta estructura:

```markdown
# 📋 Informe de Auditoría del Sitio Web (Gianna E-commerce)

## 1. Resumen Ejecutivo (30 Segundos)
- **Estado General**: [Excelente / Bueno con detalles / Requiere atención inmediata]
- **Módulos Auditados**: [Catálogo, Ficha de Producto, Carrito, Checkout, Layout]
- **Hallazgos Totales**: [X] Críticos, [Y] Altos, [Z] Medios, [W] Bajos/Mejoras
- **Prioridad Inmediata #1**: [Descripción breve de lo más urgente]

---

## 2. Tabla Resumen de Hallazgos

| ID | Severidad | Módulo / Vista | Problema Detectado | Archivo Afectado |
|---|---|---|---|---|
| WEB-01 | 🔴 Crítico | Checkout | Error al calcular subtotal de variantes | `CheckoutForm.jsx` |
| WEB-02 | 🟡 Medio | Producto | Inconsistencia en color de badge | `ProductoView.jsx` |

---

## 3. Detalle de Hallazgos y Soluciones

### [WEB-01] [🔴 Crítico] Título descriptivo del problema
- **Ubicación**: [archivo.jsx:L45-L60](file:///ruta/al/archivo.jsx#L45-L60)
- **Problema**: Explicación clara y sin rodeos del comportamiento erróneo o visualmente defectuoso.
- **Impacto**: Cómo afecta a la clienta o al negocio (ej. "la clienta no puede enviar el mensaje a WhatsApp").
- **Solución Propuesta**:
```jsx
// Código corregido directo
```

---

## 4. Próximos Pasos y Plan de Corrección
Pregunta al usuario si desea que apliques las correcciones automáticamente archivo por archivo.
```
