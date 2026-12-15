# Checklist de Seguridad/Lógica Frontend (Módulo de Caja)

Aplica a React, Vue, o Blade+Alpine/jQuery. Las secciones marcadas
[React]/[Vue]/[Blade] son específicas; el resto aplica a los tres.

## 1. Confianza en el cliente (el error más común)

- [ ] Ningún cálculo financiero que importe para el arqueo (Esperado en
      Gaveta, Total Facturado, Diferencia) se calcula SOLO en el frontend y
      se envía como valor de confianza al backend. El frontend puede
      mostrarlo para UX, pero el backend debe recalcularlo desde los datos
      reales en BD antes de guardar el cierre. Buscar patrones como:
      ```js
      // riesgo: el monto mostrado en pantalla se envía tal cual
      await fetch('/api/cajas/cerrar', {
        method: 'POST',
        body: JSON.stringify({ monto_esperado: totalCalculadoEnJS })
      })
      ```
      Si el backend usa ese `monto_esperado` en vez de recalcularlo, un
      usuario podría manipularlo desde DevTools (Network tab → Edit and
      Resend, o interceptando con un proxy) antes de que llegue al server.
- [ ] Validaciones de "no puedes retirar más de lo que hay en caja" deben
      existir también en el backend, no solo como `disabled` de un botón o
      validación de formulario en cliente — eso se puede saltar fácilmente.
- [ ] Roles/permisos que ocultan botones ("Cerrar Caja" solo visible para
      admin) son solo cosmética si el endpoint correspondiente no re-valida
      el rol server-side. Confirmar que ocultar el botón no sea la única
      capa de protección.

## 2. Manejo de sesión y tokens

- [ ] Tokens de autenticación no se guardan en `localStorage` si el
      proyecto es sensible a XSS (preferible cookie `httpOnly` +
      `secure` + `sameSite`). Si usan `localStorage`/`sessionStorage`,
      documentarlo como riesgo medio (XSS podría robar el token) y
      verificar que al menos haya CSP razonable.
- [ ] Cierre de sesión invalida el token en backend también (no solo borra
      el token del cliente) — si no hay endpoint de logout que invalide
      server-side, un token robado sigue siendo válido indefinidamente.
- [ ] Requests a endpoints de caja incluyen el token en headers
      (`Authorization: Bearer ...`), no en query string (se filtra en logs
      de servidor/proxy/analytics).

## 3. Doble envío / condiciones de carrera en UI

- [ ] Botones de acciones sensibles ("Cerrar Caja & Arqueo", "Retirar
      Efectivo") se deshabilitan inmediatamente al hacer clic (mientras la
      request está en curso), para evitar doble submit por doble clic o
      lag de red. Buscar si el `onClick`/`onSubmit` tiene guard contra
      reentrada:
      ```jsx
      // riesgo: sin guard, doble clic dispara dos requests
      <button onClick={cerrarCaja}>Cerrar Caja</button>
      ```
      ```jsx
      // mejor
      <button onClick={cerrarCaja} disabled={isSubmitting}>Cerrar Caja</button>
      ```
      (Esto es UX + defensa en profundidad; el backend igual debe ser
      idempotente como respaldo real — ver `laravel-backend.md`.)

## 4. Exposición de datos e inputs

- [ ] Inputs de "Concepto/Motivo" en retiros y movimientos manuales — si
      ese texto se renderiza luego en el historial sin sanitizar, es un
      vector de XSS almacenado. Revisar:
      - [React] React escapa por defecto salvo `dangerouslySetInnerHTML` —
        confirmar que no se use eso para renderizar el "Concepto/Motivo".
      - [Vue] Similar con `v-html` — confirmar que no se use para texto
        libre de usuario.
      - [Blade] `{{ $concepto }}` escapa automáticamente; `{!! $concepto !!}`
        NO escapa — si aparece esto último para datos de usuario, es
        hallazgo de XSS.
- [ ] Ejemplo real observado en este proyecto: un motivo de anulación decía
      "porque si xd" — no es un problema de seguridad en sí, pero confirma
      que el campo acepta texto libre sin restricciones; vale la pena
      verificar longitud máxima y que no se use para inyectar HTML/scripts
      en reportes o PDFs generados a partir de ese texto.
- [ ] El PDF/ticket oficial generado al cerrar caja — si se genera en
      backend a partir de datos ya guardados, bien. Si se genera en
      frontend con datos que el usuario pudo alterar en el DOM antes de
      exportar (ej. con extensiones de navegador o editando el estado),
      no debería considerarse un documento con validez de auditoría.

## 5. Manejo de errores y feedback

- [ ] Errores de API no se muestran crudos al usuario (stack traces,
      mensajes de excepción de Laravel) — deben mapearse a mensajes
      genéricos en la UI, con el detalle real solo en logs de backend/
      herramienta de monitoreo.
- [ ] Si una request de "Cerrar Caja" falla a mitad de camino (ej. timeout
      después de que el backend ya procesó pero antes de que la respuesta
      llegue), la UI no debe asumir que falló y reintentar ciegamente sin
      verificar el estado real (podría duplicar el cierre si el backend no
      es idempotente — de nuevo, cross-check con la sección de
      idempotencia en `laravel-backend.md`).

## 6. Consistencia visual/funcional específica de Caja

(Menos "seguridad", más "bugs de lógica visibles al usuario" — vale la pena
incluirlos en el reporte igual porque afectan confiabilidad del arqueo.)

- [ ] Garantías recibidas y devueltas se muestran diferenciadas de ventas
      reales en la UI (ver `business-rules.md` sección 1) — si están
      mezcladas visualmente, el cajero puede malinterpretar cuánto dinero
      es "del negocio" al hacer el conteo físico.
- [ ] El monto "Digital/QR" está claramente etiquetado como "no cuenta en
      el conteo físico de gaveta", para que el cajero no intente sumarlo al
      efectivo real durante el arqueo.
- [ ] Si hay paginación o filtros en el historial de movimientos, confirmar
      que el total mostrado en las tarjetas resumen corresponde a TODOS los
      movimientos del turno, no solo a la página/filtro actualmente visible
      (bug común: mostrar "Total: X" calculado solo sobre los registros
      visibles en la tabla paginada).
