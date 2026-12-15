# Análisis de impacto: de "qué cambié" a "qué debo revisar"

Objetivo: que la revisión sea proporcional al cambio. Un ajuste en un componente de UI no necesita auditar migraciones; una migración nueva sí necesita revisar todo lo que lee esa tabla. Este documento explica cómo pasar de los archivos modificados a un **mapa de impacto** y a una **lista corta de verificaciones**.

## 1. Clasificar cada archivo cambiado
Para cada archivo, anota: tipo de cambio (nuevo / modificado / eliminado / renombrado), qué hace el cambio en una frase, y su **radio de impacto**:

| Radio | Ejemplos | Qué implica |
|---|---|---|
| Local | Texto, estilo, función privada, componente usado en un solo sitio | Revisar el archivo y su pantalla/flujo |
| Compartido | Helper, trait, servicio, hook, componente reutilizado, middleware, modelo | Buscar **todos** los usos y revisar los más críticos |
| Contrato | Ruta/endpoint, Resource/respuesta JSON, Form Request, payload de jobs, props públicas | Revisar al consumidor del otro lado (backend ↔ frontend) |
| Datos | Migración, seeder, cambio de casts/enums, scopes globales | Revisar datos existentes, consultas que usan esas columnas, reportes |
| Entorno | `.env.example`, `config/`, build, dependencias, CI | Revisar el servidor/entorno de producción |

## 2. Encontrar lo que el cambio afecta (impacto hacia afuera)
Usa búsqueda en el código, no memoria:

- **Función/método/clase modificada** → `grep -rn "NombreClase\|nombreMetodo" app/ src/ routes/ tests/` para ver quién la llama.
- **Ruta o endpoint cambiado** → buscar la URL en el frontend (`grep -rn "/api/ventas" src/`) y en pruebas, apps móviles o integraciones.
- **Campo de respuesta renombrado/eliminado** → buscar su uso en componentes (`venta.total_pagado`).
- **Columna de BD agregada/cambiada/eliminada** → buscar en modelos (`$fillable`, `$casts`), consultas, reportes, exportaciones, seeders, factories y vistas.
- **Modelo modificado** → relaciones, scopes, observers, eventos y policies que lo usan.
- **Request/validación modificada** → qué formularios del frontend envían esos datos.
- **Componente/hook compartido** → todas las pantallas que lo importan (`grep -rn "import .*NombreComponente"`).
- **Dependencia actualizada o añadida** → changelog de la versión (cambios incompatibles) y dónde se usa.
- **Archivo eliminado** → verificar que nada lo importa/referencia todavía.

Registra el resultado como tabla:

```
| Archivo cambiado | Qué hace el cambio | Radio | Afecta a (archivos/pantallas/endpoints) | Riesgo |
```

## 3. Elegir qué secciones del checklist aplicar
Usa esta matriz para cargar **solo** lo necesario de `backend.md` / `frontend.md` / `deploy-checklist.md`:

| Si el cambio incluye… | Revisar en backend.md | Revisar en frontend.md | Revisar en deploy-checklist.md |
|---|---|---|---|
| Migración / esquema | §3, §2, §4 | Campos que muestra/envía el frontend (§3, §5) | §1 (backup), §3 (orden), §6 (rollback) |
| Ruta / controller nuevo | §1, §2, §8, §9 | Que el frontend lo consuma bien (§3) | §5 (smoke test) |
| Lógica de negocio (ventas, pagos, stock, cajas, alquileres) | §4, §3, §9 | Cálculos y formularios (§5) | §5, §6 |
| Validación / Form Request | §2 | Manejo de errores 422 (§3, §5) | — |
| Consulta / reporte / listado | §5, §2 | Paginación y estados vacíos (§6, §7) | — |
| Job / cola / tarea programada | §7, §6 | — | §3 (`queue:restart`), §7 |
| Permisos / roles / auth | §1, §9 | Rutas protegidas y sesión expirada (§2) | §5 (probar cada rol) |
| Respuesta de API (Resource/JSON) | §8, §1 (datos expuestos) | §3 | §3 (orden backend→frontend) |
| Componente/pantalla de UI | — | §4, §5, §7, §8 | — |
| Llamadas a API / estado en frontend | — | §3, §4 | §5 |
| Configuración / `.env` / dependencias | §10, §1 | §1, §10 | §2, §3 |
| Subida/descarga de archivos | §1 (archivos) | §3, §7 | §2 (permisos, `storage:link`) |

Si un cambio no aparece en la matriz, decide por el radio de impacto de la sección 1.

## 4. Revisión sobre el diff, con contexto
- Lee cada hunk del diff **con el archivo completo alrededor**, no solo las líneas verdes: un cambio correcto aislado puede romper un supuesto de 30 líneas más arriba.
- Pregunta en cada archivo: ¿qué comportamiento cambia?, ¿qué casos no considera?, ¿qué pasaba antes con los datos existentes?
- Para código **eliminado**, confirma que no era usado en otro lugar.
- Para código **sin cambios pero afectado** (llamadores, consumidores), revisa si sigue siendo compatible aunque no esté en el diff. Estos son los bugs que más se escapan.

## 5. Escenarios a probar, derivados del cambio
Antes de cerrar, escribe 3-6 escenarios concretos y específicos del cambio (no genéricos). Ejemplo para "agregué descuento a la venta":
1. Venta sin descuento (comportamiento anterior intacto).
2. Descuento del 0 %, 100 % y mayor a 100 %.
3. Descuento con decimales y total que redondea.
4. Venta antigua (sin el campo nuevo) al abrirse en el listado y el detalle.
5. Usuario sin permiso de aplicar descuentos.
6. Reporte/caja del día que suma ventas con y sin descuento.

Indica cuáles ejecutaste y cuáles quedan para que el usuario pruebe manualmente.

## 6. Qué NO revisar
- No audites archivos que no cambiaron ni son afectados por el cambio; menciónalos solo si descubres un riesgo real.
- No propongas refactors o mejoras de estilo en código no tocado.
- Si detectas un problema **preexistente** fuera del alcance, anótalo aparte en "Observaciones fuera de alcance" sin mezclarlo con los bloqueantes.
