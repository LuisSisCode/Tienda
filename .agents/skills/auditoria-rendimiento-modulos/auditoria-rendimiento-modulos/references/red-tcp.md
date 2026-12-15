# Capa de red: TCP, no UDP

## Por qué esto ya está resuelto por defecto

Este stack usa, todos por defecto sobre **TCP**:
- HTTP/HTTPS (React ↔ Laravel API): TCP siempre, incluso HTTP/2.
- PostgreSQL (Laravel ↔ BD): el protocolo de PostgreSQL corre sobre TCP.
- Redis (colas, caché): TCP por defecto (o socket Unix local, que tampoco es UDP).

**UDP no es apto para nada de esto** porque no garantiza entrega ni orden de los paquetes — para tráfico transaccional (ventas, caja, inventario) eso sería inaceptable: se podrían perder o desordenar datos. No hay ningún escenario en este proyecto donde UDP sea la respuesta correcta. Si en algún momento se evalúa usar UDP "para ganar velocidad", la recomendación es no hacerlo — la latencia de este tipo de app no viene del protocolo de transporte, viene de los puntos ya cubiertos en los otros checklists (queries N+1, falta de índices, re-renders, etc.).

La auditoría de esta capa entonces no es "¿usamos TCP?" (sí, siempre) sino **"¿estamos usando bien las ventajas de TCP?"**:

## Qué revisar

### 1. Conexiones persistentes / keep-alive
- HTTP: confirmar que el servidor (nginx/Apache delante de PHP-FPM) tiene `keep-alive` habilitado, para que el frontend no abra una conexión TCP nueva por cada request.
- PostgreSQL: revisar si hay **connection pooling** (ej. PgBouncer) si el módulo genera muchas conexiones cortas concurrentes (picos de Caja/Ventas) — abrir/cerrar conexión TCP a PostgreSQL en cada request es costoso comparado con reusar un pool.
- Laravel: revisar configuración de `persistent` connections en `config/database.php` si aplica al driver usado.

### 2. HTTP/2
- Confirmar que el servidor sirve HTTP/2 (multiplexa varias requests en una sola conexión TCP, reduciendo el overhead de abrir conexiones nuevas) — relevante para el frontend React que hace múltiples llamadas a la API al cargar una vista con varios widgets (ej. Dashboard, Reportes).

### 3. Compresión
- Verificar `gzip`/`brotli` habilitado en las respuestas HTTP del backend — reduce el tamaño transferido sobre la misma conexión TCP, especialmente relevante para respuestas de Reportes con muchos registros.

### 4. WebSockets (si el sistema de notificaciones los usa)
- WebSockets corren sobre TCP (arrancan como un handshake HTTP y luego mantienen la conexión TCP abierta) — no hay UDP involucrado aquí tampoco. Si el módulo de notificaciones (stock/alquileres/caja mencionado en el proyecto) usa Laravel Reverb/Pusher/Soketi, confirmar que la conexión se mantiene estable y no se está reabriendo constantemente (indicador de mala config de keep-alive/heartbeat).

### 5. Cuidado con HTTP/3 (QUIC) — la única excepción real a "todo es TCP"
- HTTP/3 usa QUIC, que en efecto corre **sobre UDP** (aunque a nivel de aplicación se comporta como TCP confiable, con retransmisión y orden garantizados — no es UDP "crudo").
- Si el hosting/CDN (ej. Cloudflare, ya usado para R2) habilita HTTP/3 automáticamente, **no es un problema** — QUIC resuelve el problema de pérdida/desorden que tendría UDP puro, y de hecho puede mejorar la latencia en redes móviles/inestables (relevante si el sistema se usa desde tablets/POS en la tienda).
- Distinción clave para el informe: "UDP crudo" (inadecuado, no usar) vs. "QUIC/HTTP3 sobre UDP" (aceptable y potencialmente beneficioso, gestionado automáticamente por el CDN, no requiere acción manual salvo confirmarlo).

## Qué reportar

- Confirmar explícitamente en el informe: "Todo el tráfico del módulo (API REST, conexión a PostgreSQL, Redis) opera sobre TCP; no se identificó ni se requiere UDP."
- Si se detecta ausencia de keep-alive, pooling, HTTP/2 o compresión, reportarlo como hallazgo de severidad media con la recomendación de configuración específica (no es un problema de protocolo, es de configuración del servidor).
