---
name: auditoria-rendimiento-modulos
description: >
  Audita el rendimiento de un módulo con backend Laravel 13 (PHP 8.5) y frontend React. Úsala siempre que el usuario pida "revisar rendimiento", "medir performance", "auditar módulo", "optimizar backend/frontend", "hacer más rápida la app", o pregunte si un módulo necesita índices o procedimientos almacenados. Cubre consultas N+1, uso de índices vs. procedimientos almacenados en PostgreSQL, caché (Redis/query cache), paginación, re-renders innecesarios en React, tamaño de bundle, y verificación de que la comunicación cliente-servidor (HTTP, PostgreSQL, WebSockets) va sobre TCP y no UDP. Aplica a cualquier módulo del sistema (Inventario, Ventas, Alquileres, Caja, Compras, Finanzas, Reportes, etc.), no solo a uno específico.
---

# Auditoría de rendimiento de módulos (Laravel 13 + PHP 8.5 + React)

Esta skill guía una auditoría de rendimiento completa de un módulo específico (ej. Inventario, Reportes, Ventas) en un stack Laravel 13 / PHP 8.5 (backend) + React (frontend), típicamente con PostgreSQL. El objetivo final es un **informe accionable** con hallazgos, severidad y recomendaciones concretas — no solo teoría.

No asumas nada por defecto: mide, lee código real, y solo entonces recomienda.

## Flujo de trabajo

1. **Delimitar el módulo** — Preguntar o inferir qué módulo se audita (ej. "Reportes"). Ubicar sus piezas:
   - Backend: `app/Http/Controllers/.../<Modulo>Controller.php`, `app/Models/`, migraciones relacionadas, `routes/api.php`
   - Frontend: componentes React relacionados (páginas, hooks, servicios de API)
   - Si el usuario no da rutas exactas, usa `bash_tool`/`view` para buscarlas (`grep -ri` por nombre del módulo).

2. **Analizar backend Laravel** — Ver `references/backend-laravel.md`. Busca específicamente:
   - Consultas N+1 (relaciones cargadas dentro de loops sin `with()`/`load()`)
   - Falta de paginación en listados grandes
   - Serialización pesada (API Resources vs. `toArray()` crudo)
   - Trabajos pesados que deberían ir a colas (`Jobs`/`Queue`) en vez de bloquear la request
   - Uso (o ausencia) de caché para datos que cambian poco (Redis)
   - Validaciones o middleware duplicado/costoso en cada request

3. **Analizar base de datos** — Ver `references/base-datos-indices-vs-sp.md`. Para cada consulta "cara" identificada en el paso 2:
   - Ejecutar (o pedir que se ejecute) `EXPLAIN ANALYZE` sobre la query real
   - Decidir con el árbol de decisión si conviene **índice**, **índice compuesto**, **vista materializada** o **procedimiento almacenado** — no recomendar SP por defecto, son la excepción, no la regla
   - Revisar si ya existen índices redundantes o sin uso

4. **Analizar frontend React** — Ver `references/frontend-react.md`. Busca:
   - Re-renders innecesarios (props inline, falta de `memo`/`useMemo`/`useCallback` en listas grandes)
   - Listas largas sin virtualización (ej. Inventario con miles de productos)
   - Llamadas a la API sin caché/deduplicación (React Query, SWR, o manual)
   - Bundle: imports pesados no code-splitteados, dependencias duplicadas
   - Debounce ausente en buscadores/filtros que disparan requests en cada tecla

5. **Verificar capa de red / protocolo (TCP, no UDP)** — Ver `references/red-tcp.md`. Este stack (HTTP/REST, PostgreSQL, Redis) debe operar **siempre sobre TCP**, que es el default en Laravel/Postgres/Node — UDP no es apto para este tipo de tráfico transaccional (no garantiza entrega ni orden). La auditoría aquí NO es "cambiar a TCP" (ya lo es), sino verificar que nada esté mal configurado y que se aprovechen las ventajas de TCP: keep-alive, conexiones persistentes/pool, compresión, HTTP/2. Presta atención especial si el usuario usa WebSockets (notificaciones) o HTTP/3 — ver el archivo de referencia para cuándo eso sí introduce UDP (QUIC) y qué implica.

6. **Generar el informe** — Usa el formato de `references/formato-informe.md`. Un informe por módulo, con:
   - Resumen ejecutivo (semáforo: 🟢🟡🔴)
   - Tabla de hallazgos con severidad, evidencia (archivo/línea o query), y recomendación concreta
   - Sección aparte de "Índices/SP recomendados" con el DDL exacto propuesto
   - Sección aparte de "React" con cambios concretos de código
   - Prioridad de implementación (qué hacer primero)

   Si el hallazgo amerita un archivo entregable (informe largo, script SQL, etc.), créalo como artifact/archivo real en `/mnt/user-data/outputs`, no solo en el chat.

## Reglas rápidas (siempre aplican)

- **Nunca recomiendes un procedimiento almacenado como primera opción.** Solo cuando: (a) la lógica requiere múltiples pasos transaccionales que deben ejecutarse atómicamente en el servidor, (b) mover el cálculo a la BD reduce drásticamente el tráfico de red (ej. agregaciones sobre millones de filas para Reportes), o (c) hay razones de seguridad para no exponer la lógica al backend. Si un índice o una query bien escrita resuelve el problema, esa es la respuesta.
- **Toda claim de rendimiento debe tener evidencia** — no digas "esto es lento", muestra el `EXPLAIN ANALYZE`, el tiempo de respuesta medido, o el número de queries (N+1 detectado).
- **PHP 8.5 / Laravel 13 específico**: aprovechar OPcache, JIT si aplica, `Model::query()` con `select()` explícito (no `select *`), `chunkById` para lotes grandes, `Http::pool()` para llamadas externas paralelas.
- **No propongas UDP para nada de esto.** Si en algún punto surge la tentación (ej. "para que sea más rápido"), explica por qué UDP es inadecuado para HTTP/BD transaccional (sin garantía de entrega/orden) en vez de sugerirlo.
- Si el módulo ya se auditó antes en la conversación, no repitas hallazgos ya resueltos — pregunta si se re-audita desde cero o solo lo pendiente.

## Archivos de referencia

- `references/backend-laravel.md` — checklist detallado backend (N+1, colas, caché, serialización)
- `references/base-datos-indices-vs-sp.md` — árbol de decisión índices vs. procedimientos almacenados, PostgreSQL específico
- `references/frontend-react.md` — checklist detallado frontend (re-renders, virtualización, bundle)
- `references/red-tcp.md` — verificación de capa de transporte (TCP vs UDP), keep-alive, HTTP/2, WebSockets
- `references/formato-informe.md` — plantilla del informe final
