# Checklist de Despliegue y Rollback — American Giana

> **Ventana recomendada:** Desplegar en **horario de poco movimiento** (fuera de horas pico de caja/POS) y **avisar previamente a los usuarios** de tienda y administración antes de iniciar la actualización.

---

## 1. Verificaciones previas en Staging (antes de tocar producción)

1. **Permisos de `CREATE EXTENSION pg_trgm` en PostgreSQL:**
   ```sql
   SELECT current_user, rolsuper FROM pg_roles WHERE rolname = current_user;
   ```
   - Si `rolsuper = true` o el usuario es dueño/tiene `CREATE` en la BD (y `pg_trgm` es *trusted* en PostgreSQL 13+), la migración `000003` funcionará directamente.
   - Si falla por permisos, un superusuario debe ejecutar `CREATE EXTENSION IF NOT EXISTS pg_trgm;` antes del deploy.
2. **Prueba de concurrencia real:** Ejecutar paso a paso [verificacion-concurrencia.md](./verificacion-concurrencia.md) en staging (nunca en producción).
3. **Prueba completa de `migrate` y `rollback` en staging** con `pg_dump` previo:
   - Tomar `pg_dump` de staging.
   - Ejecutar `php artisan migrate --force`.
   - Probar `php artisan migrate:rollback --step=4 --force` y volver a migrar.

---

## 2. Orden de Despliegue en Producción

1. **Respaldo previo obligatorio (`pg_dump`):**
   ```bash
   pg_dump -U <usuario> -h <host> -Fc <base_datos> > backup_pre_deploy_$(date +%Y%m%d_%H%M%S).dump
   ```
2. **Desplegar Backend y Migraciones PRIMERO** (antes que el frontend):
   Las 4 migraciones son aditivas/retrocompatibles:
   - `2026_12_07_000001_create_venta_and_alquiler_pagos_tables`
   - `2026_12_07_000002_add_cliente_nombre_to_ventas_table`
   - `2026_12_07_000003_add_trgm_index_to_ventas_cliente_nombre` (`$withinTransaction = false`, `CONCURRENTLY`)
   - `2026_12_07_000004_make_id_caja_nullable_in_devoluciones_table`

   ```bash
   php artisan migrate --force
   php artisan config:cache
   php artisan route:cache
   php artisan cache:clear
   ```
3. **Verificar que no haya índices inválidos tras `CREATE INDEX CONCURRENTLY`:**
   ```sql
   SELECT indexrelid::regclass
   FROM pg_index
   WHERE NOT indisvalid;
   ```
   - Debe devolver **0 filas**.
   - Si aparece `idx_ventas_cliente_nombre_trgm`, eliminar el índice inválido y volver a crearlo:
     ```sql
     DROP INDEX CONCURRENTLY IF EXISTS idx_ventas_cliente_nombre_trgm;
     ```
     y volver a ejecutar la migración (o `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ventas_cliente_nombre_trgm ON ventas USING gin (cliente_nombre gin_trgm_ops);`).
4. **Publicar Frontend:**
   - Compilar `npm run build --prefix frontend` y desplegar `frontend/dist/`.
5. **Verificación post-despliegue:**
   - Ejecutar todas las consultas de [verificacion-post-deploy.sql](./verificacion-post-deploy.sql) pasando la hora exacta del deploy en `:'fecha_despliegue'`.
   - Comunicar el cambio de permisos de reportes usando [cambios-roles.md](./cambios-roles.md).

---

## 3. Plan de Rollback

> **ADVERTENCIA CRÍTICA:** **NO ejecutes `php artisan migrate:rollback` si ya existen ventas o alquileres con pagos mixtos en producción (`venta_pagos` / `alquiler_pagos`), o si ya existen devoluciones sin caja (`devoluciones.id_caja IS NULL`).**
> - `migrate:rollback` eliminaría `venta_pagos` y `alquiler_pagos` con su desglose de pagos, y la migración `000004` abortará si existen filas con `id_caja NULL`.
> - En ese escenario, **corrige hacia adelante** con un hotfix o **restaura el respaldo `pg_dump`** tomado en el paso 1.

Si el fallo ocurre **inmediatamente durante el deploy antes de recibir operaciones mixtas ni devoluciones sin caja**:
```bash
git checkout <commit_anterior>
php artisan migrate:rollback --step=4 --force
php artisan cache:clear && php artisan route:cache && php artisan config:cache
```
y republicar el `dist/` anterior del frontend.
