# Checklist de Seguridad Backend — Laravel 13 (Módulo de Caja)

Checklist orientado específicamente a un módulo financiero/de caja. No es un
checklist genérico de OWASP — prioriza lo que suele fallar en este tipo de
módulo (dinero, concurrencia, auditoría).

## 1. Autorización (no solo autenticación)

- [ ] Cada endpoint de caja (`abrir`, `cerrar`, `ingresar-efectivo`,
      `retirar-efectivo`, `registrar-movimiento`) usa `Policy` o `Gate`
      explícito, no solo `auth:sanctum`/`auth:api` en la ruta. Estar
      autenticado no debería bastar para operar cualquier caja.
- [ ] Verificar que un cajero solo pueda operar sobre **su propia caja
      abierta**, no sobre cualquier `caja_id` que envíe en el request. Buscar
      patrones como:
      ```php
      // MAL: confía en el ID que manda el cliente sin verificar dueño/turno
      $caja = Caja::find($request->caja_id);
      $caja->update([...]);
      ```
      ```php
      // BIEN: valida que el turno pertenece al usuario autenticado y está abierto
      $caja = Caja::where('id', $request->caja_id)
          ->where('usuario_apertura_id', auth()->id())
          ->where('estado', 'abierta')
          ->firstOrFail();
      ```
- [ ] Acciones sensibles (retiro grande, anulación, cierre con diferencia
      significativa) — ¿requieren un segundo nivel de aprobación (rol
      admin/supervisor) o solo el mismo cajero puede autorizarlas todas?
      Revisar si existe algún control de "cuatro ojos" para montos altos.
- [ ] Un cierre de caja ya confirmado (`estado = 'cerrada'`) — ¿el
      controlador de update/edit rechaza explícitamente cualquier intento de
      modificar ese registro o sus movimientos asociados? Buscar si existe
      un middleware, observer, o validación a nivel de modelo (`booted()`
      con `static::updating()`) que lo bloquee, no solo una convención de
      no llamar ese endpoint desde el frontend.

## 2. Validación de montos y datos financieros

- [ ] Form Requests dedicados (`CerrarCajaRequest`, `RetiroEfectivoRequest`,
      etc.), no `$request->all()` directo al modelo.
- [ ] Montos validados como `numeric|min:0` como mínimo; para retiros,
      validar contra el saldo disponible en el propio servidor (no confiar
      en un "saldo esperado" que mande el frontend).
      ```php
      // riesgo: el frontend calculó el "esperado" y lo manda, el backend lo
      // usa sin recalcular server-side
      'monto_esperado' => $request->monto_esperado, // <- nunca confiar en esto
      ```
      El backend debe recalcular `Esperado en Gaveta` desde los movimientos
      reales en BD, ignorando cualquier valor de "esperado" que venga del
      cliente.
- [ ] Precisión decimal: columnas monetarias como `decimal:10,2` (o similar)
      en el modelo, no `float`/`double`, para evitar errores de redondeo
      acumulados en sumas de muchos movimientos.
- [ ] Validar rangos razonables (ej. un retiro no debería poder exceder el
      total físico esperado en gaveta) — revisar que exista esa regla de
      negocio server-side, no solo un `min:0`.

## 3. Integridad transaccional

- [ ] Operaciones que tocan múltiples tablas (ej. cerrar caja = actualizar
      `cajas` + insertar en `historial_cierres` + posiblemente actualizar
      saldo de garantías pendientes) deben envolverse en
      `DB::transaction()`:
      ```php
      DB::transaction(function () use ($request, $caja) {
          $caja->update([...]);
          MovimientoCaja::create([...]);
          // ...
      });
      ```
      Buscar operaciones multi-paso sin transacción — riesgo de estado
      inconsistente si falla a la mitad.
- [ ] Uso de `lockForUpdate()` en la fila de la caja al procesar
      cierre/retiro, para evitar condiciones de carrera si dos requests
      llegan casi simultáneos (doble clic, reintento de red):
      ```php
      $caja = Caja::where('id', $id)->lockForUpdate()->firstOrFail();
      ```
- [ ] Idempotencia en el cierre: si el mismo request de "cerrar caja" llega
      dos veces (doble clic, reintento), ¿el segundo intento falla
      limpiamente (caja ya cerrada) en vez de duplicar el registro de
      cierre o sobreescribir datos?

## 4. Mass assignment y exposición de datos

- [ ] Modelos (`Caja`, `MovimientoCaja`) usan `$fillable` explícito (lista
      blanca), no `$guarded = []`. Especial atención a que campos como
      `estado`, `usuario_cierre_id`, `diferencia` NO sean asignables
      masivamente desde input de usuario — deben setearse solo desde lógica
      del servidor.
- [ ] Recursos API (`CajaResource`, `MovimientoCajaResource` o
      `toArray()` manual) no exponen campos internos innecesarios (IDs de
      otros usuarios, notas internas de auditoría no destinadas al cajero,
      etc.) a roles que no deberían verlos.
- [ ] Logs y respuestas de error no filtran detalles de stack trace o
      queries SQL en producción (`APP_DEBUG=false`, manejo de excepciones
      centralizado en `bootstrap/app.php` / `Handler.php`).

## 5. Auditoría e inmutabilidad

- [ ] Cada movimiento de caja registra `usuario_id` real del que ejecuta la
      acción (del token/sesión autenticada), nunca un campo que el cliente
      pueda enviar libremente (ej. `registrado_por` como texto libre desde
      el frontend sin cruzar con `auth()->id()`).
- [ ] Existe soft-delete o, mejor, **no existe delete en absoluto** para
      movimientos de caja — un registro financiero no debería poder
      eliminarse, solo revertirse con un movimiento compensatorio auditable
      (ver "tipos de movimiento" en `business-rules.md`).
- [ ] Timestamps (`fecha_cierre`, `created_at`) se generan en el servidor
      (`now()`), nunca se aceptan del request del cliente.

## 6. Rate limiting y abuso

- [ ] Endpoints de retiro/anulación tienen `throttle:` en la ruta o
      middleware dedicado, para limitar intentos repetidos (fuerza bruta de
      pequeños retiros, o abuso de un token comprometido).
- [ ] Verificar protección CSRF en rutas web (si usa sesión/Blade) —
      Laravel 13 la trae por defecto, pero confirmar que no se desactivó
      accidentalmente para las rutas de caja (`VerifyCsrfToken` excepciones).

## 7. Consultas y ORM

- [ ] Sin queries raw concatenando input de usuario directamente:
      ```php
      // MAL
      DB::select("SELECT * FROM movimientos_caja WHERE concepto LIKE '%$busqueda%'");
      ```
      ```php
      // BIEN — bindings o Eloquent
      MovimientoCaja::where('concepto', 'like', "%{$busqueda}%")->get();
      ```
- [ ] Filtros de fecha/rango en reportes no permiten IDOR (ej. cambiar
      `caja_id` en la URL de un reporte y ver cajas de otras sucursales sin
      que el scope de tenant/sucursal se aplique automáticamente — revisar
      si hay un Global Scope de tenant aplicado a los modelos relevantes).

## 8. Laravel 13 específico

- [ ] Revisar uso de `Number::currency()` (helper nativo desde Laravel 12+)
      para formateo de montos en vez de manipulación manual de strings, si
      aplica al proyecto.
- [ ] Si usa el nuevo sistema de rate limiting basado en `Limit::perMinute()`
      con contexto, confirmar que las rutas de caja lo tengan configurado
      explícitamente y no dependan solo del default global.
- [ ] Confirmar versión real de dependencias vía `composer.json` /
      `composer.lock` — un "Laravel 13" con paquetes de terceros
      desactualizados (ej. librerías de PDF/reportes usadas para el ticket
      de cierre) puede tener CVEs conocidos independientes del framework.
      Si tienes acceso a `composer.lock`, es válido correr
      `composer audit` (si el entorno de bash lo permite) para chequear
      vulnerabilidades conocidas en dependencias.
