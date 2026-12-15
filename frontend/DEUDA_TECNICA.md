# Registro de Deuda Técnica y Dependencias Internas - American Gianna Admin

## 1. Módulo Escáner de Código de Barras (`src/hooks/useBarcodeScanner.js`)

- **Dependencia de Implementación Interna**: `restoreReactInputValue` utiliza `Object.getOwnPropertyDescriptor(prototype, 'value').set` para notificar a la propiedad interna `_valueTracker` de React en componentes controlados (`useState`).
- **Acción Requerida en Futuros Upgrades de React**:
  - **Revisión Obligatoria**: Al actualizar React a una nueva versión mayor (ej. React 19 -> React 20), verificar que los componentes controlados de React continúen sincronizando su estado `useState` al invocar el setter nativo de `HTMLInputElement` y emitir eventos sintéticos burbujeantes `input` y `change`.
  - **Prueba de Verificación**: Verificar la restauración de estado en componentes controlados sin corrupción.
