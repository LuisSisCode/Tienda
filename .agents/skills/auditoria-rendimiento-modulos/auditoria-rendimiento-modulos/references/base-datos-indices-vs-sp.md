# Índices vs. Procedimientos almacenados (PostgreSQL)

No se decide "a ojo". Se decide con evidencia (`EXPLAIN ANALYZE`) y el árbol de abajo.

## Paso 1: Medir antes de tocar nada

```sql
EXPLAIN ANALYZE
SELECT ...  -- la query real que usa el módulo
```

Buscar en el output:
- `Seq Scan` sobre una tabla grande → candidato fuerte a índice
- `cost` alto y `actual time` alto → confirma que es un cuello de botella real, no teórico
- `Nested Loop` con muchas iteraciones → posible falta de índice en la columna de join

Si la query ya usa `Index Scan` y el tiempo es bajo (unos pocos ms), **no hay nada que optimizar** — no agregues índices "por si acaso": cada índice tiene costo de escritura y espacio.

## Paso 2: ¿Necesita índice?

Sí, si:
- Hay `WHERE`, `JOIN` o `ORDER BY` frecuente sobre una columna sin índice y la tabla es grande (miles+ de filas) — típico en Inventario (productos), Ventas, Movimientos.
- Hay búsquedas por texto (ej. buscador de productos por nombre/código de barras) → considerar índice normal (`btree`) para igualdad/prefijo, o `GIN`/`pg_trgm` si es búsqueda parcial (`ILIKE '%...%'`).
- Hay filtros combinados frecuentes (ej. `WHERE tienda_id = ? AND estado = ? AND fecha BETWEEN ? AND ?` en Reportes/Caja) → índice **compuesto**, en el orden de selectividad (columna más selectiva primero, normalmente `tienda_id` o `fecha` según el patrón de uso real).
- Hay soft deletes (`deleted_at`) y casi todas las queries filtran `WHERE deleted_at IS NULL` → índice parcial:
  ```sql
  CREATE INDEX idx_productos_activos ON productos (id) WHERE deleted_at IS NULL;
  ```

No, si:
- La tabla es pequeña (cientos de filas, ej. `categorias`, `tallas`, `colores`) — el `Seq Scan` ahí es más rápido que usar un índice.
- La columna tiene baja cardinalidad y no se filtra sola (ej. un booleano `activo` sin combinarlo con otra columna) — considerar índice parcial en vez de índice simple.
- Ya existe un índice que cubre el caso (revisar `\d nombre_tabla` en psql antes de crear uno nuevo — evitar índices redundantes).

## Paso 3: ¿Necesita vista materializada en vez de índice?

Cuando el problema no es "falta índice" sino "la agregación en sí es cara" (típico en **Reportes**: sumas, agrupaciones sobre miles de ventas/movimientos):
- Si el reporte se consulta seguido pero los datos subyacentes no cambian cada segundo (ej. reporte diario de ventas), una **vista materializada** con refresh programado (`REFRESH MATERIALIZED VIEW CONCURRENTLY`) suele ganarle a optimizar la query cruda.
- Si necesita estar siempre actualizado al segundo, no es candidato a vista materializada — ahí sí optimizar la query con índices adecuados.

## Paso 4: ¿Necesita procedimiento almacenado?

Esto es la **excepción**, no la primera opción. Solo cuando aplica alguno de estos casos concretos:

1. **Atomicidad multi-paso real**: una operación que debe garantizar consistencia entre varias tablas en una sola transacción del lado del servidor y donde hacerlo desde PHP implicaría múltiples round-trips de red que sí importan (ej. cierre de caja que actualiza caja + movimientos + auditoría en un solo paso atómico).
2. **Reducción real de tráfico de red**: cálculos pesados sobre grandes volúmenes de datos donde traer las filas a PHP para procesarlas sería mucho más lento que agregarlas en la BD (ej. reportes financieros con agregaciones sobre cientos de miles de filas).
3. Nunca lo uses solo "porque es más rápido" sin medir — en la mayoría de los casos de este proyecto (Laravel + Eloquent bien escrito + índices correctos) una query bien optimizada es suficiente y más mantenible que un SP.

Si se decide usar SP: documentarlo bien (son más difíciles de versionar que las migraciones de Laravel), y considerar si una función SQL simple (`CREATE FUNCTION`) es suficiente en vez de un procedimiento completo.

## Plantilla para proponer un índice en el informe

```sql
-- Justificación: <qué query lo necesita y por qué (EXPLAIN ANALYZE adjunto)>
CREATE INDEX idx_<tabla>_<columnas> ON <tabla> (<col1>, <col2>);
```

Siempre incluir el `EXPLAIN ANALYZE` antes/después si es posible, para demostrar la mejora real.
