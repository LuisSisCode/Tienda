# Checklist frontend — React

## 1. Re-renders innecesarios

Buscar patrones problemáticos:

```jsx
// MAL: función nueva en cada render, rompe memo de los hijos
<ProductoRow onClick={() => handleClick(producto.id)} />
```

```jsx
// BIEN
const handleClickProducto = useCallback((id) => handleClick(id), [handleClick]);
```

- Componentes que renderizan listas grandes (Inventario, Movimientos, Reportes) deben envolver el ítem de fila en `React.memo`.
- Evitar objetos/arrays literales creados inline como props (`style={{...}}`, `data={[...]}`) — se recrean en cada render y rompen `memo`.
- Usar React DevTools Profiler (si el usuario tiene acceso) para confirmar re-renders reales antes de "optimizar a ciegas".

## 2. Listas largas → virtualización

- Si un listado puede tener cientos/miles de filas (Inventario con ~2000+ productos, según contexto del proyecto), **no** renderizar todo el DOM de una vez.
- Usar virtualización (`react-window` o `@tanstack/react-virtual`) para renderizar solo las filas visibles.
- Combinar con paginación del backend (ver checklist backend) — virtualización no reemplaza paginación, las complementa quitando trabajo del DOM cuando el bloque cargado ya es grande.

## 3. Llamadas a la API — caché y deduplicación

- Preferir React Query / SWR (o equivalente) en vez de `useEffect` + `fetch` manual repetido — dan caché, deduplicación de requests en vuelo, y revalidación configurable.
- Si ya usan `fetch`/`axios` manual: verificar que no se dispare la misma consulta dos veces por render (`useEffect` con dependencias mal puestas es la causa típica).
- Definir `staleTime`/tiempo de caché según el dato: catálogos (categorías, tallas) → caché larga; Caja/Ventas en tiempo real → caché corta o ninguna.

## 4. Debounce en buscadores/filtros

- Cualquier input que dispare una request por cada tecla (buscador de productos, filtro de reportes) debe llevar debounce (200-400ms típico) para no saturar el backend.

## 5. Bundle y carga inicial

- Verificar code-splitting por ruta (`React.lazy` + `Suspense`) — el módulo de Reportes o Configuración no debería cargarse si el usuario está en Ventas.
- Revisar imports pesados: librerías de gráficos, exportación a Excel/PDF en el frontend, etc. — cargarlas solo cuando se necesitan (import dinámico), no en el bundle principal.
- Buscar dependencias duplicadas o versiones distintas de la misma librería (`npm ls <paquete>` o revisar `package.json`/lockfile).

## 6. El hook de barcode scanner y otros hooks custom

- Dado que el proyecto ya tiene un `useBarcodeScanner` con workaround de `_valueTracker`, revisar que hooks custom similares no generen listeners duplicados si el componente se remonta (memory leak típico: `useEffect` sin cleanup en `addEventListener`).

## 7. Qué medir concretamente

- Tiempo hasta interactivo (TTI) de la vista del módulo — Lighthouse o Web Vitals si están disponibles.
- Número de requests de red al cargar la vista (Network tab) y si hay duplicados.
- Tamaño del bundle del módulo (si hay code-splitting, el chunk específico).
- Cantidad de re-renders de un componente de lista al interactuar con un filtro (React DevTools Profiler), antes/después de aplicar `memo`/`useCallback`.
