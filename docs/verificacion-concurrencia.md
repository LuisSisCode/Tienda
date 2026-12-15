# Verificación Manual de Concurrencia (`FOR SHARE` vs `FOR UPDATE`)

> **IMPORTANTE:** Ejecutar este procedimiento **únicamente en un entorno de staging / pruebas** parecido a producción (PostgreSQL), **NUNCA en la base de datos de producción**.

## Objetivo
Comprobar que `CajaService::cerrarCaja()` (que adquiere `SELECT ... FOR UPDATE` sobre `cajas`) **espera** a que termine una venta, alquiler, devolución o reversión en curso (que adquiere `SELECT ... FOR SHARE` sobre `cajas`), y que el corte de cierre incluye esa transacción sin perder ventas ni provocar deadlocks.

## Precondiciones
1. Existe exactamente **1 caja abierta** (`estado = 'abierta'`, ej. `id_caja = X`).
2. Abrir **dos terminales** conectadas por `psql` a la misma base de datos de staging.

---

## Paso a paso

### Paso 1 — Sesión A (simula una venta en curso sin confirmar aún)
```sql
BEGIN;
SELECT id_caja, estado, monto_apertura
FROM cajas
WHERE estado = 'abierta'
FOR SHARE;
```
**Resultado esperado:** Devuelve inmediatamente la fila de la caja abierta. La transacción queda abierta manteniendo un `RowShareLock` (`FOR SHARE`) sobre esa fila de `cajas`.

### Paso 2 — Sesión B (simula `cerrarCaja()` ejecutándose al mismo tiempo)
```sql
BEGIN;
SELECT id_caja, estado, monto_apertura
FROM cajas
WHERE estado = 'abierta'
FOR UPDATE;
```
*(Alternativamente, desde otra terminal/request HTTP, disparar `POST /api/admin/cajas/cerrar` mientras Sesión A sigue abierta).*

**Resultado esperado:** La **Sesión B queda bloqueada esperando** (no devuelve resultado ni error todavía), porque `FOR UPDATE` es incompatible con el `FOR SHARE` retenido por la Sesión A.

*(Opcional en una 3.ª sesión para confirmar el bloqueo)*:
```sql
SELECT pid, wait_event_type, wait_event, state, left(query, 80) AS query
FROM pg_stat_activity
WHERE datname = current_database() AND wait_event_type = 'Lock';
```
Debe verse a Sesión B esperando en `Lock` / `tuple` o `transactionid`.

### Paso 3 — Sesión A (simula el `INSERT` de la venta y confirma `COMMIT`)
En Sesión A, registra el movimiento/venta (o simplemente confirma la transacción):
```sql
-- (Opcional: insertar venta de prueba ligada a id_caja = X)
COMMIT;
```
**Resultado esperado:**
1. En cuanto Sesión A ejecuta `COMMIT;`, **Sesión B se desbloquea de inmediato** y obtiene la fila de la caja con `FOR UPDATE`.
2. Si Sesión B era el endpoint `cerrarCaja()`, `obtenerResumenCaja($caja)` se ejecuta **después** de adquirir el `FOR UPDATE` (y por tanto **después** del `COMMIT` de Sesión A), por lo que en `READ COMMITTED` el resumen del cierre **incluye la venta de Sesión A**.
3. Al finalizar Sesión B (`COMMIT` del cierre), cualquier venta posterior leerá `estado = 'cerrada'` y fallará con `422` (`No hay ninguna caja abierta`).

---

## Qué hacer si NO se cumple

- **Si Sesión B NO espera y cierra la caja antes de que Sesión A haga `COMMIT`:**
  Verifica que `VentaService`, `AlquilerService`, `ReversionVentaService` y `DevolucionService` estén ejecutando `->sharedLock()` dentro de `DB::transaction()` y que no exista caché de consulta saltándose la lectura en BD.
- **Si ocurre un deadlock (`SQLSTATE[40P01]`):**
  Verifica que ninguno de los servicios transaccionales (`VentaService`, `AlquilerService`, `ReversionVentaService`, `DevolucionService`) haga `UPDATE` sobre la tabla `cajas` después de tomar `FOR SHARE` (solo deben leer `id_caja`).
- **Si Sesión B falla por timeout de lock:**
  Revisa `lock_timeout` en PostgreSQL y asegúrate de que no haya transacciones largas o huérfanas reteniendo `FOR SHARE`.
