# Checklist de backend (Laravel/PHP; adaptable a otros frameworks)

Contenido: 1. Seguridad · 2. Validación y datos · 3. Base de datos y migraciones · 4. Lógica de negocio · 5. Rendimiento · 6. Errores y logs · 7. Colas, jobs y tareas · 8. API · 9. Pruebas · 10. Dependencias

## 1. Seguridad
- **Autenticación/autorización en cada ruta nueva o modificada**: revisa `routes/*.php` y confirma middleware (`auth:sanctum`, `can:`, roles). Una ruta nueva sin middleware es el hallazgo bloqueante más común.
- **Autorización a nivel de objeto (IDOR)**: ¿un usuario puede leer/editar/borrar registros de otro cambiando el ID en la URL? Debe haber Policy, Gate o filtro por usuario/sucursal/empresa.
- **Mass assignment**: modelos con `$guarded = []` o `$request->all()` pasado a `create()/update()` es un riesgo. Usa `$fillable` y `$request->validated()`.
- **SQL injection**: busca `DB::raw`, `whereRaw`, `selectRaw`, `orderByRaw` con variables concatenadas. Deben usar bindings (`?`) y, en `orderBy`, una lista blanca de columnas.
- **Exposición de datos**: respuestas que devuelven el modelo completo (contraseñas, tokens, costos, datos de otros). Usa API Resources o `$hidden`.
- **Subida de archivos**: validar tipo MIME real, extensión, tamaño; guardar fuera de `public` salvo necesidad; nombres generados, nunca el original.
- **Secretos**: ninguna clave, token o contraseña en el código ni en el repo. Todo por `.env` / `config()`; `env()` solo dentro de `config/` (si no, falla con `config:cache`).
- **CORS, CSRF, rate limiting**: `throttle` en login, recuperación de contraseña y endpoints costosos; CORS con orígenes concretos, no `*` con credenciales.
- **Modo debug**: `APP_DEBUG=false` y `APP_ENV=production` en producción.
- **Contraseñas y tokens**: hash con `Hash::make`, nunca en logs ni en respuestas.

## 2. Validación y datos
- Cada endpoint que escribe usa Form Request o `validate()` con reglas completas (tipo, rango, `exists:`, `unique:` ignorando el propio registro en updates).
- Montos de dinero: `decimal`, no `float`; redondeo explícito; valores negativos y cero considerados.
- Fechas y zonas horarias: consistentes (UTC en BD, conversión al mostrar).
- Campos nulos/vacíos: ¿el código asume que siempre existe una relación (`$venta->cliente->nombre`)? Usa `?->` o valida.
- Datos antiguos en producción que **no cumplen** las reglas nuevas (nuevo campo obligatorio, nuevo enum, nuevo `unique`).

## 3. Base de datos y migraciones (zona de mayor riesgo)
- Ver el SQL real: `php artisan migrate --pretend`.
- **Operaciones destructivas** (`dropColumn`, `drop`, cambio de tipo, reducir longitud, `truncate`): exigen backup verificado y confirmar que ningún código antiguo aún usa ese dato.
- **Columnas NOT NULL nuevas** en tablas con datos: deben tener `default` o hacerse en pasos (nullable → rellenar → NOT NULL).
- **Tablas grandes**: `ALTER TABLE` puede bloquear la tabla; estimar tiempo, ejecutar en horario de baja carga.
- **Índices y claves foráneas**: columnas usadas en `where/join/orderBy` frecuentes con índice; `onDelete` pensado (cascade puede borrar historial financiero sin querer).
- **`down()` funcional**: si no es reversible, documentarlo y apoyarse en backup.
- **Seeders**: ningún seeder de desarrollo (usuarios de prueba, contraseñas débiles) debe ejecutarse en producción.
- **Orden y nombres** de migraciones coherentes; no editar migraciones ya ejecutadas en producción: crear una nueva.
- Operaciones multi-tabla en `DB::transaction()`; cuidado con efectos secundarios (emails, colas) dentro de la transacción: usar `afterCommit`.

## 4. Lógica de negocio
- Flujos críticos (ventas, pagos, stock, cajas, alquileres): ¿se mantiene la consistencia si falla a la mitad? ¿hay transacción? ¿bloqueo (`lockForUpdate`) ante concurrencia (dos ventas del mismo último producto)?
- Operaciones idempotentes: un doble clic o reintento no debe duplicar cobros ni registros.
- Estados y transiciones válidas (no se puede anular una venta ya anulada, cerrar una caja cerrada).
- Cálculos de totales, impuestos, descuentos y saldos: comprobar con 2-3 casos manuales, incluyendo bordes (0, decimales, descuentos del 100%).
- Cambios en reglas de negocio: ¿los registros existentes siguen siendo válidos y se muestran bien?

## 5. Rendimiento
- **N+1**: bucles que acceden a relaciones sin `with()`. Revisa listados y reportes.
- Listados sin paginación ni límite; `->get()` sobre tablas grandes; `->all()` en producción.
- Consultas de reportes con agregados pesados: índices, cache, o ejecutarlas en cola.
- Trabajo pesado dentro de la petición HTTP (PDF, Excel, correos, APIs externas): mover a jobs.
- Llamadas a APIs externas con `timeout` y manejo de fallo.

## 6. Errores y logs
- Sin `dd()`, `dump()`, `var_dump()`, `print_r`, `ray()`, `Log::info` con datos sensibles (contraseñas, tokens, tarjetas, documentos).
- `try/catch` que **traga** excepciones sin registrar ni responder bien.
- Mensajes de error al cliente genéricos (no trazas ni SQL).
- Códigos HTTP correctos (401, 403, 404, 422, 500), no siempre 200.

## 7. Colas, jobs y tareas programadas
- Jobs nuevos: `tries`, `timeout`, `backoff`, `failed()`; idempotentes.
- ¿Hay worker corriendo en producción (Supervisor) y se reiniciará tras el deploy (`queue:restart`)?
- Tareas en `Schedule`: ¿está el cron configurado en el servidor? ¿Se solapan (`withoutOverlapping`)?
- Jobs en cola con payload antiguo: cambios de firma de clases pueden romper jobs ya encolados.

## 8. API
- Cambios **compatibles hacia atrás**: no renombrar/eliminar campos ni cambiar tipos que el frontend (o apps móviles viejas) aún usan. Si es inevitable, versionar o desplegar en orden.
- Formato de errores de validación consistente (`422` con `errors`).
- Paginación y filtros con límites máximos.
- Rutas nuevas listadas con `php artisan route:list` y comprobadas una a una.

## 9. Pruebas
- ¿Los cambios incluyen pruebas para la lógica crítica nueva? Si no, al menos prueba manual documentada.
- Ejecutar toda la suite, no solo los tests nuevos. Un test que "se ajustó para pasar" merece sospecha: ¿cambió el comportamiento a propósito?
- Probar con distintos roles (admin, vendedor, sin permisos) las rutas nuevas.

## 10. Dependencias y configuración
- `composer.lock` actualizado y versionado; `composer install --no-dev --optimize-autoloader` funciona.
- `composer audit` sin vulnerabilidades críticas.
- Paquetes nuevos: ¿realmente necesarios, mantenidos, licencia adecuada? ¿Están en `require` y no en `require-dev` si se usan en producción?
- Nuevas variables `.env`: documentadas en `.env.example` y **creadas en el servidor de producción** antes del deploy.
- Cambios en `config/*.php`: recordar `php artisan config:clear` / `config:cache`.
