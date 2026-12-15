# Plantilla de informe de auditoría de rendimiento

Usar esta estructura para el informe final de cada módulo (como archivo `.md` o `.docx` si el usuario lo pide formal).

```markdown
# Auditoría de rendimiento — Módulo: <Nombre del módulo>
Fecha: <fecha>
Stack: Laravel 13 (PHP 8.5) + React + PostgreSQL

## Resumen ejecutivo
🟢 / 🟡 / 🔴 <estado general en una línea>

- Backend: 🟢/🟡/🔴
- Base de datos: 🟢/🟡/🔴
- Frontend: 🟢/🟡/🔴
- Red/protocolo (TCP): 🟢 (confirmado, sin hallazgos de UDP)

## Hallazgos

| # | Área | Severidad | Evidencia | Recomendación |
|---|------|-----------|-----------|----------------|
| 1 | Backend | 🔴 Alta | `ProductoController@index` — N+1 detectado, 1 + N queries por request | Agregar `->with('categoria','talla')` |
| 2 | BD | 🟡 Media | `EXPLAIN ANALYZE` muestra `Seq Scan` en `ventas` (12,000 filas, 340ms) | Crear índice compuesto `(tienda_id, fecha)` |
| 3 | Frontend | 🟡 Media | `InventarioTable` re-renderiza completo al escribir en el buscador | `React.memo` en filas + `useCallback` en handler |

## Índices / procedimientos recomendados

```sql
CREATE INDEX idx_ventas_tienda_fecha ON ventas (tienda_id, fecha);
```
Justificación: <ver EXPLAIN ANALYZE adjunto>. No se recomienda procedimiento almacenado para este caso porque <razón>.

## Cambios recomendados en frontend

- `<archivo>`: <cambio concreto con snippet corto>

## Verificación de capa de red
Todo el tráfico del módulo (API REST, PostgreSQL, Redis) opera sobre TCP. No se requiere ni se recomienda UDP en ningún punto. <notas sobre keep-alive/HTTP2/pooling si aplica>

## Prioridad de implementación
1. <hallazgo más crítico primero>
2. ...
```

## Reglas para el informe

- Cada fila de la tabla de hallazgos debe tener evidencia real (archivo/línea, query, o medición), no una suposición genérica.
- Si un área no tiene hallazgos, decirlo explícitamente ("🟢 sin hallazgos") en vez de omitirla — evita que el usuario piense que no se revisó.
- Si se genera SQL de índices, siempre en bloque de código listo para copiar/pegar en una migración de Laravel (`php artisan make:migration`).
- Si el usuario pide el informe como archivo entregable (Word/PDF/Markdown), usar la skill `docx` o `pdf` correspondiente en vez de solo mostrarlo en el chat.
