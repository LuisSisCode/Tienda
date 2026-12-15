---
name: caja-audit
description: >
  Realiza una auditoría técnica completa de un módulo de Caja / Cierre de Caja / Arqueo (cash register, POS, o "till" module) en aplicaciones Laravel 13 + frontend (React, Vue, Blade o similar). Usa esta skill SIEMPRE que el usuario pida "revisar", "auditar", "encontrar vulnerabilidades", "hacer un análisis de seguridad", "code review" o "pentest" de módulos relacionados con caja, arqueo, cierre de turno, efectivo, gaveta, ventas, alquileres, pagos, facturación, garantías/depósitos, o cualquier flujo de dinero. También úsala si el usuario menciona explícitamente "caja-audit" o pide revisar el backend Laravel y frontend juntos de un sistema de punto de venta. No esperes a que el usuario diga la palabra "vulnerabilidad" explícitamente — si menciona revisar o mejorar un módulo financiero/de caja, esta skill aplica igual.
---

# Auditoría de Módulo de Caja (Laravel 13 + Frontend)

Skill para ejecutar una revisión técnica completa y priorizada de un módulo de
Caja/Cierre de Caja/Arqueo: correctitud de las reglas de negocio financieras,
vulnerabilidades de seguridad backend (Laravel 13), vulnerabilidades y fugas
de lógica en frontend, y consistencia de datos entre ambos.

Esta skill asume que el propósito es defensivo: encontrar y corregir problemas
en un sistema que el usuario posee u opera. Si en algún punto el contexto
sugiere lo contrario (código de un sistema de terceros sin autorización clara,
intención de explotar en producción ajena), trata la tarea con cautela normal
y pide aclaración en vez de asumir.

## Cuándo NO hace falta el flujo completo

Si el usuario solo pide una pregunta puntual ("¿esta query es vulnerable a SQL
injection?", "¿cómo valido este monto?"), respóndela directamente sin correr
todo el proceso de abajo. El flujo completo es para cuando piden "revisión
completa", "auditoría", "análisis de vulnerabilidades" o similar en todo el
módulo.

## Flujo de trabajo

### Paso 0 — Reunir contexto del código real

No audites de memoria ni asumas estructura de Laravel genérica. Antes de nada:

1. Localiza el/los archivo(s) relevantes: controlador de Caja (ej.
   `CajaController.php`), servicio (ej. `CajaService.php` — mencionado por el
   usuario en conversaciones previas), modelos (`Caja`, `MovimientoCaja`,
   `Venta`, `Alquiler`, `Garantia`), migraciones/esquema de esas tablas,
   rutas (`routes/api.php` o `routes/web.php` en la sección de caja),
   form requests o validaciones, políticas/gates si existen, y el frontend
   (componentes de la pantalla de Caja, llamadas fetch/axios al API).
2. Si el usuario subió archivos, léelos con `view`. Si están en un repo
   accesible por bash, usa `grep`/`find` para localizar todo lo relacionado
   con "caja", "arqueo", "cierre", "gaveta" antes de leer archivo por
   archivo.
3. Si no tienes acceso al código (el usuario solo describe el sistema),
   dilo explícitamente y ofrece el checklist como guía para que lo revisen
   ellos, en vez de inventar hallazgos sobre código que no has visto.

**Nunca reportes una vulnerabilidad "probable" sin haber leído la línea de
código real que la causa.** Es aceptable decir "esto es un patrón de riesgo
común en Laravel, verifica si tu implementación lo tiene" solo cuando
genuinamente no tienes el archivo — pero sé claro sobre esa diferencia.

### Paso 1 — Elegir qué referencias cargar

Carga las referencias que apliquen según lo que vas a revisar:

- **`references/business-rules.md`** — SIEMPRE cárgala primero. Contiene las
  fórmulas correctas del dominio (Esperado en Gaveta, Total Facturado, Flujo
  Total, separación custodia vs. facturación, tipos de movimiento). Sin esto
  no puedes distinguir un bug real de una decisión de diseño intencional.
- **`references/laravel-backend.md`** — cárgala si vas a revisar
  controladores, servicios, modelos, migraciones, rutas o cualquier código
  PHP/Laravel del backend.
- **`references/frontend-security.md`** — cárgala si vas a revisar el
  frontend (React/Vue/Blade/JS) o las llamadas al API desde el cliente.
- **`references/severity-and-report-format.md`** — cárgala siempre que vayas
  a producir el reporte final, para mantener formato y niveles de severidad
  consistentes entre auditorías.

### Paso 2 — Ejecutar la revisión

Recorre el código con las tres lentes en paralelo (no hace falta hacer tres
pasadas separadas del archivo, pero sí ten las tres listas de chequeo
presentes mentalmente):

1. **Lógica de negocio financiera** (usa `business-rules.md`): ¿el cálculo
   de "Esperado en Gaveta" es correcto? ¿Las garantías se tratan como
   custodia y no como facturación? ¿Los tipos de movimiento (venta,
   alquiler, garantía, devolución de garantía, anulación) están bien
   diferenciados en el modelo de datos, no solo en la UI? ¿Qué pasa si dos
   cajeros abren turno al mismo tiempo? ¿Qué pasa con garantías que quedan
   pendientes entre turnos (saldo de custodia que debe persistir, no
   resetearse en cada cierre)?
2. **Seguridad backend Laravel 13** (usa `laravel-backend.md`): autorización
   por rol/turno/dueño del recurso, validación de montos, protección contra
   condiciones de carrera en operaciones de caja concurrentes, integridad
   de auditoría (nadie debe poder editar un cierre ya confirmado), mass
   assignment, exposición de datos sensibles en respuestas API, límites de
   tasa en operaciones sensibles (retiros, anulaciones), consistencia
   transaccional (DB transactions) en operaciones multi-tabla.
3. **Seguridad y lógica frontend** (usa `frontend-security.md`): validación
   solo en cliente sin respaldo en servidor, exposición de montos o lógica
   de negocio en JS que debería vivir en backend, manejo de sesión/tokens,
   manipulación de montos vía DevTools antes de enviar al API, race
   conditions en doble clic sobre "Cerrar Caja" o "Retirar Efectivo".

### Paso 3 — Priorizar y reportar

No entregues una lista plana de 40 observaciones sin orden. Usa
`severity-and-report-format.md` para clasificar cada hallazgo por severidad
(Crítico / Alto / Medio / Bajo / Mejora) e incluye para cada uno:

- Qué es el problema, en una frase clara (evita jerga innecesaria si el
  usuario no la usa).
- Dónde está (archivo + línea o función si aplica).
- Por qué importa (impacto concreto: "un cajero podría cerrar la caja dos
  veces y duplicar el efectivo esperado", no solo "falta validación").
- Cómo corregirlo, con código de ejemplo cuando sea código (usa
  `create_file` si el fix es largo o son varios archivos — no pegues
  parches enormes en el chat).

Cierra siempre el reporte con un resumen ejecutivo de 3-5 líneas al inicio
(antes del detalle), pensado para alguien que solo tiene 30 segundos: cuántos
hallazgos críticos hay y cuál es el riesgo #1 a resolver primero.

### Paso 4 — Ofrecer aplicar las correcciones

Después de reportar, pregunta si quiere que apliques los fixes directamente
al código (no asumas que sí — algunos usuarios solo quieren el diagnóstico
para llevarlo a su equipo de desarrollo). Si aceptan, corrige archivo por
archivo, explicando brevemente cada cambio, y vuelve a correr el checklist
relevante sobre el resultado final antes de darlo por cerrado.

## Notas de alcance

- Esta skill cubre Laravel 13 específicamente para el backend; si el usuario
  menciona otro framework backend (Node/Express, Django, etc.), la sección
  `laravel-backend.md` no aplica — usa los principios generales de
  `severity-and-report-format.md` y aplica equivalentes del framework que
  corresponda basándote en conocimiento general, dejando claro que esa parte
  no viene de una referencia específica cargada.
- El frontend puede ser React, Vue, o Blade+Alpine/jQuery — `frontend-security.md`
  cubre los tres, con secciones diferenciadas.
- No es una skill de pentesting activo (no ejecuta ataques contra un servidor
  en vivo). Es revisión de código estático + diseño de lógica de negocio. Si
  el usuario pide pruebas activas contra un entorno real, aclara que puedes
  ayudar a preparar casos de prueba pero no lanzar tráfico de ataque contra
  sistemas de terceros o sin confirmar que es su propio entorno de desarrollo.
