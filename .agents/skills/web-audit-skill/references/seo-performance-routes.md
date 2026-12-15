# Referencia: Rendimiento, SEO, Enrutamiento y Buenas Prácticas

Esta referencia define las comprobaciones técnicas de arquitectura frontend, SEO semántico, optimización de assets y manejo de rutas en la aplicación React.

---

## 1. Enrutamiento y Navegación (`react-router`)

1. **Navegación Interna**:
   - Todo enlace interno dentro de la tienda debe usar `<Link to="...">` o `useNavigate()` de `react-router-dom`. **Nunca usar etiquetas `<a href="...">` para rutas internas**, ya que provocarían recargas completas de página perdiendo el estado del carrito o filtros.
2. **Scroll Restoration**:
   - Toda página debe ejecutar `window.scrollTo(0, 0)` en su montaje (`useEffect`) para evitar que el usuario aterrice en el medio de la nueva página.
3. **Manejo de Rutas 404 / Desconocidas**:
   - Rutas no coincidentes deben mostrar una vista de error amigable con botón de retorno al catálogo.

---

## 2. SEO y Metadatos Semánticos

Cada página debe optimizar su presencia y legibilidad para motores de búsqueda y redes sociales:

| Página | Título Recomendado (`document.title`) |
|---|---|
| Inicio | `Gianna Fashion Store \| Vestidos de Fiesta, Fajas y Moda Femenina` |
| Catálogo | `Catálogo de Moda y Vestidos \| Gianna Fashion Store` |
| Producto Detalle | `[Nombre de Prenda] \| Gianna Fashion Store` |
| Carrito | `Tu Carrito de Compras \| Gianna Fashion Store` |
| Pedido Confirmado | `Pedido recibido \| Gianna Fashion Store` |
| Nosotros / Contacto | `[Sección] \| Gianna Fashion Store` |

### Estructura Semántica HTML5:
- Un único elemento `<h1>` principal por vista.
- Jerarquía estricta de encabezados (`h1` -> `h2` -> `h3`) sin saltarse niveles por razones de estilo.
- Uso de `<main>`, `<header>`, `<footer>`, `<nav>`, `<section>` y `<article>` para delimitar regiones.

---

## 3. Optimización de Imágenes y Rendimiento

1. **Carga Diferida (`loading="lazy"`)**:
   - Todas las imágenes del catálogo bajo el primer pliegue visual deben usar `loading="lazy"` y `decoding="async"`.
2. **Aspect Ratio y Prevención de Saltos (CLS)**:
   - Los contenedores de imágenes de producto deben tener proporciones fijas (ej. `aspect-[3/4]` o `aspect-square`) y fondo de carga suave (`bg-surface-alt`) para evitar saltos bruscos mientras descargan las fotos.
3. **Manejo de Fallbacks**:
   - Si una imagen falla al cargar (`onError`), debe sustituirse por un placeholder elegante de la marca o un degradado sutil con el logotipo.

---

## 4. Accesibilidad (A11y) y Formularios

- **Campos de formulario**: Todo `<input>`, `<select>` y `<textarea>` debe contar con su correspondiente `<label htmlFor="...">` y mensajes de error asociados con `aria-invalid` o descripciones claras.
- **Botones con íconos**: Botones que solo contienen íconos (ej. botón de cerrar modal, papelera del carrito, compartir) deben incluir `aria-label="Descripción de la acción"` para lectores de pantalla.
- **Contraste de Color**: Textos pequeños deben tener un ratio de contraste mínimo de 4.5:1 respecto al color de fondo.
