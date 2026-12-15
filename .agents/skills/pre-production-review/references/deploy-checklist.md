# Checklist de despliegue (transversal)

Contenido: 1. Antes de tocar producción · 2. Entorno y secretos · 3. Orden de despliegue · 4. Comandos típicos (Laravel + SPA) · 5. Verificación posterior (smoke tests) · 6. Rollback · 7. Monitoreo · 8. Higiene del repositorio

## 1. Antes de tocar producción
- [ ] Todo el trabajo está commiteado en una rama; el diff final fue leído completo.
- [ ] La rama está actualizada con la base (`main`) y sin conflictos mal resueltos (buscar `<<<<<<<`, `>>>>>>>`).
- [ ] Pruebas, lint y build pasan (backend y frontend).
- [ ] **Backup reciente de la base de datos y de los archivos subidos**, y se comprobó que se puede restaurar (un backup que nunca se restauró es una suposición).
- [ ] Se eligió un horario de bajo tráfico, sobre todo si hay migraciones o cambios en ventas/pagos/caja.
- [ ] Alguien sabe que se va a desplegar y está disponible después (no desplegar y desconectarse).
- [ ] Hay un probado en un entorno intermedio (staging) o, como mínimo, con una copia de datos reales anonimizados.

## 2. Entorno y secretos
- [ ] `.env` de producción tiene todas las variables nuevas (comparar con `.env.example`).
- [ ] `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL` correcto (HTTPS).
- [ ] `APP_KEY` presente y no regenerada (cambiarla invalida sesiones y datos cifrados).
- [ ] Credenciales de BD, correo, almacenamiento, pasarelas de pago: de **producción**, no de pruebas.
- [ ] `.env`, claves privadas y dumps de BD **no** están en el repositorio (`git ls-files | grep -E "\.env$|\.pem$|\.sql$"`). Si algún secreto se subió alguna vez, **rotarlo**, aunque se haya borrado después.
- [ ] CORS, dominios permitidos y `SANCTUM_STATEFUL_DOMAINS`/cookies (`SESSION_DOMAIN`, `SameSite`, `Secure`) coinciden con los dominios reales.
- [ ] HTTPS activo, certificado vigente, redirección de HTTP a HTTPS.
- [ ] Permisos de carpetas (`storage`, `bootstrap/cache`) correctos y sin 777; `public/storage` enlazado si se usan archivos.
- [ ] Zona horaria, cola (`QUEUE_CONNECTION`), caché y sesión configuradas para producción (no `sync`/`file` si hay varios servidores).

## 3. Orden de despliegue
Regla: **nunca debe haber un momento en que el código desplegado y la base de datos / la otra mitad de la app sean incompatibles.**

1. **Cambios aditivos primero**: migraciones que solo agregan (tablas/columnas nullable) son seguras antes del código nuevo.
2. **Backend antes que frontend** cuando el frontend nuevo necesita endpoints o campos nuevos; el backend debe seguir sirviendo al frontend viejo hasta que el nuevo esté publicado.
3. **Frontend antes que backend** solo si el frontend nuevo funciona con la API actual.
4. **Cambios destructivos al final**, en un despliegue posterior: eliminar columnas/endpoints solo cuando ningún código en producción los use.
5. Si un cambio es incompatible (renombrar campo, cambiar significado): hacerlo en fases (soportar ambos → migrar → retirar el viejo).
6. Considerar modo mantenimiento (`php artisan down`) únicamente cuando el cambio realmente lo requiera, y con mensaje y duración estimada.

## 4. Comandos típicos (adaptar al proyecto)
Backend Laravel (verificar antes de ejecutar):
```bash
git pull origin main
composer install --no-dev --optimize-autoloader
php artisan migrate --force          # tras revisar con --pretend y tener backup
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan queue:restart            # reinicia workers con el código nuevo
# si cambió OPcache/PHP-FPM: recargar php-fpm
```
Frontend SPA:
```bash
npm ci
npm run build                        # con las variables de entorno de producción
# publicar el contenido de dist/ o build/ y limpiar caché del CDN si existe
```
Notas: `route:cache` falla si hay rutas con closures; `config:cache` rompe `env()` fuera de `config/`. Si algo "no cambia" tras el deploy, sospechar de cachés (Laravel, OPcache, navegador, CDN, service worker).

## 5. Verificación posterior (smoke tests)
Hacer inmediatamente tras desplegar, en producción:
- [ ] La app carga; sin errores en consola del navegador ni en Network (404, 500, CORS).
- [ ] Login/logout con un usuario real de cada rol.
- [ ] Recorrer el flujo principal afectado por los cambios (crear, editar, listar, eliminar) y el flujo de negocio crítico (ej. una venta de prueba controlada).
- [ ] Revisar `storage/logs/laravel.log` (o el sistema de logs) sin errores nuevos.
- [ ] Que corran las colas y tareas programadas (un job de prueba, `schedule:list`).
- [ ] Correos/notificaciones y subida de archivos funcionan, si se tocaron.
- [ ] Rendimiento aceptable en las pantallas más pesadas.
- [ ] Si hay datos de prueba creados en la verificación, limpiarlos o marcarlos.

## 6. Rollback (definirlo ANTES de desplegar)
- [ ] Se conoce el commit/tag anterior estable y cómo volver a él (`git revert`/redeploy del tag, no `reset --hard` en el servidor sin respaldo).
- [ ] Código: guardar la versión anterior del frontend (carpeta de build previa) para restaurar en segundos.
- [ ] Base de datos: ¿`migrate:rollback` es seguro o implicaría pérdida de datos? Si no es reversible, el plan es **restaurar el backup** (y se sabe cuántos datos nuevos se perderían).
- [ ] Criterio claro de cuándo revertir (ej.: error en login, ventas fallando, errores 500 > X%) y quién decide.
- [ ] Tras el rollback: limpiar cachés y reiniciar workers.

## 7. Monitoreo
- [ ] Logs de errores accesibles; idealmente alertas (Sentry, Bugsnag, correo) activas.
- [ ] Observar los primeros 15–60 minutos tras el deploy: errores, tiempos de respuesta, uso de CPU/memoria/disco.
- [ ] Backups automáticos y espacio en disco suficientes.

## 8. Higiene del repositorio
- [ ] Sin archivos temporales: `*.log`, `node_modules`, dumps `.sql`, `.DS_Store`, copias `*.bak`, `*.orig`.
- [ ] Mensajes de commit comprensibles; si se usan tags/versiones, etiquetar el release (`git tag v1.x.x`).
- [ ] Documentar en el README/CHANGELOG qué cambió, nuevas variables de entorno y pasos manuales.
- [ ] Documentar el despliegue realizado (fecha, versión, quién, incidencias) para futuras referencias.
