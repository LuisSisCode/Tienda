# Checklist backend — Laravel 13 / PHP 8.5

## 1. Consultas N+1

Buscar en Controllers/Models/Services patrones como:

```php
// MAL: N+1 — una query extra por cada producto
$productos = Producto::all();
foreach ($productos as $p) {
    echo $p->categoria->nombre; // dispara 1 query por producto
}
```

```php
// BIEN
$productos = Producto::with('categoria', 'talla', 'color')->get();
```

Cómo detectarlo sin adivinar:
- Buscar `grep -rn "foreach" app/Http/Controllers` y revisar si dentro se accede a relaciones (`->model->campo`) sin `with()`/`load()` previo.
- Si hay Laravel Telescope o Debugbar instalado, revisar el conteo de queries por request (objetivo: constante, no proporcional al número de filas).
- Si no hay herramienta de profiling, activar temporalmente el query log:
  ```php
  DB::enableQueryLog();
  // ... código ...
  dd(DB::getQueryLog());
  ```

## 2. Paginación

- Cualquier listado (Inventario, Ventas, Movimientos) debe usar `paginate()` o `cursorPaginate()`, nunca `get()`/`all()` sin límite en endpoints que alimentan tablas del frontend.
- Para exportes o reportes masivos, usar `chunkById()` o `lazy()` para no cargar todo en memoria.
- `cursorPaginate()` es preferible a `paginate()` en tablas grandes con muchos registros (evita el `COUNT(*)` costoso de `paginate()` y el problema de "offset alto" en paginación tradicional).

## 3. Serialización / API Resources

- Preferir `JsonResource`/`ResourceCollection` con campos explícitos en vez de devolver el modelo Eloquent crudo (evita filtrar columnas sensibles y reduce el payload).
- Revisar que no se estén serializando relaciones completas cuando el frontend solo necesita 2-3 campos (ej. devolver `categoria.nombre` en vez del objeto `categoria` completo si es lo único que se usa).

## 4. Trabajos pesados → colas

Cualquier operación que:
- Genere PDFs/reportes grandes
- Envíe notificaciones masivas
- Procese imágenes (más allá del `ImageOptimizerService` ya usado)
- Haga cálculos de agregación pesados (cierres de caja, reportes financieros con muchos registros)

...debería despacharse a un `Job` en cola (`ShouldQueue`) en vez de bloquear la request HTTP. Verificar que Redis esté configurado como driver de colas (`QUEUE_CONNECTION=redis`), ya usado en el proyecto para otras cosas.

## 5. Caché

- Datos que cambian poco (categorías, tallas, colores, configuración de tienda) → cachear con `Cache::remember()` (Redis), con invalidación explícita en los eventos de mutación correspondientes (ya hay precedente de esto en SisAcademica con TTL de 24h).
- Cuidado con cachear datos de Caja/Ventas en tiempo real — ahí la consistencia importa más que la velocidad; no cachear agresivamente.

## 6. Middleware y validación

- Revisar que middleware costoso (ej. el de restricción de horario/red mencionado en auditorías previas) no haga queries innecesarias en cada request — si consulta configuración, cachearla.
- `FormRequest` con reglas de validación debe ser específico por endpoint, no genérico y sobrecargado.

## 7. PHP 8.5 / OPcache

- Confirmar que OPcache está habilitado en producción (`opcache.enable=1`, `opcache.validate_timestamps=0` en prod con deploy que limpie caché).
- Usar tipado estricto (`declare(strict_types=1)`) donde sea posible — ayuda al JIT y detecta bugs antes.
- Evitar `select *` — usar `select()` explícito en queries grandes (Reportes, Movimientos) para reducir I/O y memoria.
- `Http::pool()` si el módulo hace varias llamadas HTTP externas (ej. verificación de stock con proveedor) — ejecutarlas en paralelo, no secuencial.

## 8. Qué medir concretamente

Para cada endpoint del módulo, reportar (con evidencia real, no estimada):
- Número de queries por request
- Tiempo de respuesta (p50/p95 si hay datos, o al menos una medición simple con `microtime()` o herramienta de profiling)
- Tamaño del payload de respuesta (KB)
- Si usa caché: hit/miss
