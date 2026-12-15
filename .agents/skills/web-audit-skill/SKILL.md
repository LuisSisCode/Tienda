---
name: web-audit
description: >
  Realiza una auditoría técnica, visual y funcional exhaustiva del Sitio Web / Tienda Online pública (E-commerce / Catálogo / Carrito / Checkout / Páginas públicas) en aplicaciones React + Tailwind / Vanilla CSS. Usa esta skill SIEMPRE que el usuario pida "revisar el sitio web", "auditar la tienda", "hacer code review del frontend público", "verificar el flujo de compra", "auditar el catálogo", "revisar diseño y consistencia visual", "verificar enlaces a WhatsApp", o encontrar errores visuales, de rendimiento, UX o lógica en las páginas públicas de la web de Gianna Fashion Store. No esperes a que el usuario use la palabra "auditoría" explícitamente — si pide revisar cualquier aspecto del sitio web o catálogo público, esta skill aplica.
---

# Auditoría Exhaustiva del Sitio Web Público (Frontend React / Gianna E-commerce)

Skill para ejecutar una revisión técnica y visual minuciosa del sitio web público de Gianna Fashion Store: consistencia del sistema de diseño de marca, correctitud de los flujos de navegación y catálogo, integridad del carrito y checkout a WhatsApp, rendimiento, SEO y experiencia responsive móvil/desktop.

Esta skill examina el frontend público ubicado principalmente en `frontend/src/web/` y sus componentes asociados.

---

## Cuándo NO hace falta el flujo completo

Si el usuario solo hace una pregunta puntual (ej. "¿dónde está el botón de WhatsApp?", "¿cómo cambio el padding de esta tarjeta?"), respóndela directamente sin desplegar todo el informe de auditoría. El flujo completo es para cuando piden "revisar el sitio", "auditoría completa", "code review del sitio web" o análisis integral de la web.

---

## Flujo de Trabajo

### Paso 0 — Reconocimiento del Código Real

Nunca audites de memoria ni asumas componentes genéricos. Antes de emitir cualquier juicio:

1. **Localiza los archivos del sitio web público**:
   - Módulos principales: `frontend/src/web/modules/` (`inicio/`, `catalogo/`, `producto/`, `carrito/`, `nosotros/`, `contacto/`).
   - Páginas: `frontend/src/web/pages/` (`InicioPage.jsx`, `CatalogoPage.jsx`, `ProductoPage.jsx`, `CarritoPage.jsx`, `PedidoConfirmadoPage.jsx`, etc.).
   - Componentes compartidos: `frontend/src/web/components/` (`layout/Header.jsx`, `layout/Footer.jsx`, `catalogo/TarjetaProducto.jsx`, etc.).
   - Estado y lógica: `frontend/src/web/lib/` (`carrito.js`, `catalogo.js`, `whatsapp.js`, `mappers/`).
   - Configuración y diseño: `frontend/src/web/config/site.js`, `frontend/src/index.css` (variables CSS y tokens de marca).
2. **Usa `grep_search` y `view_file`** para inspeccionar las líneas exactas de código antes de reportar un fallo o inconsistencia.
3. **Compara contra el comportamiento esperado del negocio**: catálogo de prendas, compra/alquiler, tallas, colores, código de barras/SKU, checkout directo a WhatsApp y confirmación en `/pedido-confirmado`.

---

### Paso 1 — Seleccionar y Cargar Referencias

Carga las guías de referencia según el alcance de la revisión:

- **`references/ui-ux-design-system.md`** — *Cargar siempre.* Guía del sistema de diseño de Gianna (paleta `--color-brand`, `--color-cobre`, `--color-surface`, tipografías *Playfair/Outfit*, micro-animaciones, contraste y responsive).
- **`references/checkout-cart-flows.md`** — *Cargar para flujos de conversión.* Manejo de estado del carrito, cálculo de precios y subtotales, selectores de talla/color/modalidad, formulario de checkout, generación de mensajes de WhatsApp y página de confirmación.
- **`references/seo-performance-routes.md`** — *Cargar para calidad técnica.* Rutas en `react-router`, lazy loading, títulos de página dinámicos (`document.title`), meta tags, manejo de imágenes, accesibilidad (a11y) y estados de carga/error.
- **`references/severity-and-report-format.md`** — *Cargar para estructurar el reporte final.* Estandariza los niveles de severidad y el formato ejecutivo + técnico.

---

### Paso 2 — Ejecutar la Auditoría Multidimensional

Examina el código bajo cuatro ejes en paralelo:

#### 1. Consistencia Visual y Sistema de Diseño (UI/UX)
- ¿Se respetan los tokens y colores de marca (`bg-surface`, `text-brand`, `border-cobre`) o hay estilos ad-hoc/colores genéricos hardcodeados (`#ffffff` deslumbrante, grises desalineados)?
- ¿La jerarquía tipográfica es armónica (títulos en serif *Playfair*, textos y números en sans *Outfit*)?
- ¿El diseño se adapta fluidamente desde pantallas móviles (360px) hasta pantallas ultrawide sin desbordes horizontales ni márgenes apretados?
- ¿Los botones interactivos, modales y enlaces tienen feedback táctil/visual claro (`hover`, `active:scale`, transiciones suaves)?

#### 2. Lógica Funcional y Flujos de Conversión
- **Catálogo y Filtros**: ¿Los filtros por categoría/subcategoría, precio y búsqueda funcionan sin desincronizar la URL ni resetear estados inesperadamente?
- **Ficha de Producto**: ¿El selector de variantes (talla, color, modalidad compra/alquiler) actualiza dinámicamente el precio y el código de barra?
- **Carrito**: ¿La suma de subtotales, cantidades `[+] [-]` y eliminación de ítems es reactiva y consistente en `localStorage`?
- **Checkout & WhatsApp**: ¿La validación de campos obligatorios (nombre, teléfono, ciudad) es estricta? ¿El mensaje enviado a WhatsApp incluye todos los datos clave (productos, códigos, tallas, destino, método de pago) en el formato correcto?

#### 3. Calidad de Código y Arquitectura Frontend
- ¿Hay separación limpia entre componentes de vista (`View.jsx`), componentes atómicos (`components/`) y lógica de negocio (`lib/`, `hooks/`)?
- ¿Existen dependencias circulares, efectos `useEffect` con dependencias faltantes o re-renders innecesarios?
- ¿Los mappers (`mappers/producto.js`) blindan a la UI frente a datos nulos o respuestas inesperadas del backend?

#### 4. Rendimiento, SEO y Accesibilidad (A11y)
- ¿Las imágenes cuentan con `alt` descriptivo y proporciones adecuadas para evitar saltos de layout (CLS)?
- ¿Cada ruta actualiza su título de documento (`document.title`) y etiquetas semánticas (`<header>`, `<main>`, `<nav>`, `<article>`, `<footer>`)?
- ¿Los contrastes de texto cumplen estándares de legibilidad sobre fondos claros/cálidos?

---

### Paso 3 — Clasificar y Estructurar el Reporte

Utiliza `severity-and-report-format.md` para ordenar los hallazgos por severidad (**Crítico**, **Alto**, **Medio**, **Bajo**, **Mejora Visual**).

Cada hallazgo debe contener:
- **Resumen del problema** en 1 frase clara.
- **Ubicación exacta**: Archivo y línea de código (`[archivo.jsx:L123](file:///...)`).
- **Impacto**: Qué experimenta la clienta o el negocio (ej. "impide enviar el pedido a WhatsApp", "desborda la pantalla en iPhone").
- **Solución recomendada**: Código de ejemplo directo y preciso.

Inicia siempre el reporte con un **Resumen Ejecutivo** (3-4 líneas) con el estado general de la web y las prioridades inmediatas.

---

### Paso 4 — Ofrecer Plan de Acción y Corrección

Tras entregar el diagnóstico, consulta al usuario si desea que apliques las correcciones directamente en el código o si prefiere resolverlas por fases.
