# Referencia: Sistema de Diseño e Identidad Visual Gianna

Esta referencia define las directrices estéticas, tokens de color, reglas tipográficas y estándares de experiencia de usuario (UX) para el sitio web público de Gianna Fashion Store.

---

## 1. Paleta de Colores de Marca y Tokens CSS

El sitio web utiliza una paleta cálida, elegante y distintiva inspirada en moda femenina premium. **Queda terminantemente prohibido el uso de colores genéricos o fondos blancos puros deslumbrantes** cuando existan tokens del sistema:

| Token / Variable CSS | Valor Hex | Uso Principal |
|---|---|---|
| `--color-surface` | `#FAF6F0` | Fondo principal cálido de todas las páginas públicas. |
| `--color-surface-alt` | `#F5EBE6` | Fondo de tarjetas secundarias, paneles, inputs y contenedores. |
| `--color-brand` | `#542831` | Color primario de marca (burdeos/vino), acentos de precio y títulos clave. |
| `--color-brand-dark` | `#3D1B23` | Estados hover y active en botones de marca. |
| `--color-cobre` | `#B87D68` | Color de acento cobrizo cálido, divisores y bordes sutiles. |
| `--color-cobre-light` | `#D4A594` | Detalles decorativos y badges secundarios. |
| `--color-charcoal` | `#2B2224` | Texto principal oscuro de alta legibilidad. |
| `--color-muted` | `#75686A` | Textos secundarios, descripciones, breadcrumbs y placeholders. |
| `--color-whatsapp` | `#25D366` / `#22c55e` | Botones de conversión a WhatsApp (fondo verde vibrante con texto blanco). |

### Reglas de Aplicación Visual:
- **Bordes y separadores**: Usar siempre opacidades del cobre (`border-cobre/15`, `border-cobre/25`, `border-cobre/40`). Evitar grises fríos `border-gray-200` desalineados.
- **Tarjetas y cajas**: Usar `bg-surface border border-cobre/25 rounded-2xl` o `bg-surface-alt border border-cobre/15 rounded-xl`.
- **Botones Primarios**: Forma pill (`rounded-full`) con padding generoso (`py-3.5 px-6` o `py-4 px-8`), sombra suave y transiciones (`transition-all active:scale-[0.99]`).

---

## 2. Jerarquía Tipográfica

El sistema tipográfico combina una tipografía serif para elegancia y una tipografía sans geométrica para legibilidad:

1. **Serif (`font-serif`)**: *Playfair Display / Cormorant Garamond*
   - Usar en: Títulos principales (`h1`, `h2`), títulos de sección, nombres de prendas destacadas y subtotales importantes.
   - Peso: `font-bold` o `font-semibold`.
2. **Sans (`font-sans`)**: *Outfit*
   - Usar en: Navegación, botones, selectores de talla/color, descripciones, formularios, etiquetas y números monetarios.
   - Peso: `font-medium`, `font-semibold` o `font-bold`.
3. **Mono (`font-mono`)**:
   - Usar en: Códigos de barra/SKU (`P956637027`, `GIA-0040`) y números de referencia técnica.

---

## 3. Checklist de Auditoría UI / UX

Al auditar cualquier vista o componente público, verificar:

- [ ] **Sin fondos deslumbrantes**: No usar `bg-white` plano sobre fondos `bg-surface` sin antes armonizarlo con `border-cobre` o `bg-surface-alt`.
- [ ] **Márgenes y Anchos Responsivos**:
  - En móviles: `px-4`, tarjetas a ancho completo, botones táctiles de mínimo 44px de altura.
  - En desktop: Contenedores centrados con `max-w-5xl` a `max-w-7xl` según la densidad de la página, sin márgenes desproporcionados ni cajas apretadas.
- [ ] **Feedback Interactivo**: Todo botón, enlace o tarjeta clickeable debe tener `hover:`, `active:`, `cursor-pointer` y estado de foco accesible.
- [ ] **Estados Vacíos**: Las vistas sin productos o carrito vacío deben mostrar ícono ilustrativo, texto cálido y botón de retorno al catálogo.
- [ ] **Micro-animaciones**: Transiciones suaves (`transition-colors duration-200`, `transition-transform`) sin saturar la pantalla con efectos lentos.
