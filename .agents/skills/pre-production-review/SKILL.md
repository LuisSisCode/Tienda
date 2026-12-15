---
name: pre-production-review
description: Revisión de los cambios específicos que el usuario hizo en local (backend y/o frontend) antes de subir a producción. Primero analiza qué cambió y a qué afecta, y luego revisa solo lo relevante, más el checklist de deploy. Úsalo SIEMPRE que el usuario diga que va a subir, desplegar, hacer deploy, publicar, pasar a producción, hacer merge a main, o pida revisar/auditar sus cambios, su diff, sus commits o su rama antes de subir; también cuando pregunte "qué debo revisar antes de producción", "está listo para producción", "revisa lo que cambié" o "checklist de deploy", aunque no mencione la palabra skill. Cubre Laravel/PHP en backend y React/JS en frontend (adaptable a otros stacks), seguridad, migraciones, rendimiento, variables de entorno, build, pruebas y plan de rollback.
---

# Revisión pre-producción (backend + frontend)

Objetivo: tomar los cambios que el usuario hizo en local y decidir con evidencia si es seguro subirlos a producción. Un deploy fallido casi nunca se debe a un solo error grande, sino a detalles pequeños (una migración destructiva, una variable de entorno que falta, un `console.log` con datos sensibles, una ruta sin autorización). Por eso la revisión combina **leer el diff** con **un checklist fijo** de lo que suele olvidarse.

Responde siempre en el idioma del usuario (por defecto español).

## Flujo de trabajo

La revisión es **guiada por los cambios**: primero se entiende qué se modificó, luego se calcula a qué afecta, y solo entonces se revisa lo que corresponde. No se audita el proyecto completo.

### 1. Delimitar el alcance exacto
Determina qué cambios entran en la revisión, en este orden de prioridad:

1. Lo que el usuario indique (archivos, carpeta, funcionalidad: "cambié el módulo de descuentos en ventas").
2. Si hay acceso al repo, ejecuta desde su raíz el script de apoyo (solo lee, no modifica):
   ```bash
   bash /ruta/al/skill/scripts/gather_changes.sh [rama-base] [ruta1 ruta2 ...]
   ```
   `rama-base` por defecto es `main`; las rutas opcionales limitan el análisis a esas carpetas/archivos. Entrega archivos cambiados clasificados, tamaño del diff y señales de alerta (`dd(`, `console.log`, `localhost`, secretos, SQL crudo, migraciones destructivas, rutas nuevas, etc.).
3. Si no hay repo, pide el `git diff`, la lista de archivos o los archivos modificados. No supongas el contenido de lo que no has visto.

Si el alcance es ambiguo (por ejemplo, hay muchos archivos y el usuario habla de un cambio puntual), pregunta una sola cosa: qué cambios quiere incluir. Si hay cambios mezclados de varios temas, sepáralos y dilo.

### 2. Entender qué hace cada cambio
Lee el diff **completo** (con el archivo entero alrededor de cada cambio, no solo las líneas modificadas). Resume en 2-4 líneas qué hacen los cambios en conjunto y señala los archivos que **no encajan** con ese objetivo (cambios accidentales, restos de pruebas).

### 3. Mapa de impacto (obligatorio antes de revisar)
Lee `references/impact-analysis.md` y construye una tabla:

```
| Archivo cambiado | Qué hace el cambio | Radio (local/compartido/contrato/datos/entorno) | Afecta a | Riesgo |
```

Busca con `grep` quién usa lo modificado (llamadores, pantallas que consumen un endpoint, consultas que usan una columna) y revisa también **esos puntos afectados aunque no estén en el diff**: ahí se esconden los bugs que más se escapan. Muestra este mapa al usuario, es la base de todo el informe.

### 4. Revisar solo lo que el cambio activa
Con la matriz de `references/impact-analysis.md` elige las secciones relevantes:

- Servidor (controllers, models, requests, services, jobs, rutas, migraciones, config) → secciones aplicables de `references/backend.md`
- Cliente (componentes, hooks, llamadas a la API, rutas, estilos, build) → secciones aplicables de `references/frontend.md`
- Despliegue → `references/deploy-checklist.md`, adaptado: backup y rollback si hay migraciones; orden de despliegue si hay cambios de contrato; variables de entorno si hay config nueva; etc. Un cambio de texto en un componente no necesita plan de migración.

Si el cambio toca ambos lados, revisa **el contrato entre ambos** (campos, endpoints, códigos de estado, formatos de error) y el orden de despliegue para no romper a los usuarios durante el deploy.

Deriva 3-6 **escenarios de prueba concretos del cambio** (casos normales, límites, datos antiguos, distintos roles) y marca cuáles verificaste y cuáles debe probar el usuario.

### 5. Verificar ejecutando, no solo leyendo
Cuando haya entorno disponible, ejecuta lo que corresponda al proyecto (detecta cuál usa mirando `composer.json`, `package.json`, `phpunit.xml`, CI), priorizando lo relacionado con el cambio y luego la suite completa:

- Backend: pruebas (`php artisan test` / `phpunit`), análisis estático (`phpstan`/`larastan`), estilo (`pint`), `composer audit` (si cambiaron dependencias), `php artisan route:list` (si hay rutas), `php artisan migrate --pretend` (si hay migraciones).
- Frontend: `npm run lint`, `npm test`, `npm run build` (el build de producción debe terminar sin errores), `npm audit --omit=dev` (si cambiaron dependencias).

Si no puedes ejecutar algo, dilo y deja el comando listo para que el usuario lo corra. Nunca afirmes que "las pruebas pasan" sin haberlas visto pasar.

### 6. Entregar el informe
Usa exactamente esta estructura:

```
# Informe pre-producción

## Veredicto
🔴 NO subir todavía  |  🟡 Subir con precauciones  |  🟢 Listo para subir
(una línea que justifique el veredicto)

## Resumen de los cambios
(2-4 líneas)

## Mapa de impacto
(tabla del paso 3: archivo, qué hace, radio, a qué afecta, riesgo)

## 🔴 Bloqueantes (corregir antes de subir)
- [archivo:línea] Problema → por qué importa → cómo corregirlo (con snippet si ayuda)

## 🟡 Importantes (recomendado corregir o mitigar)
- ...

## 🔵 Menores / mejoras
- ...

## Escenarios de prueba
- Escenario → ✅ probado / ⏭️ pendiente para el usuario

## Verificaciones ejecutadas
- ✅ / ❌ / ⏭️ (no ejecutado) por cada comando

## Plan de despliegue
1. Pasos en orden (backup, migraciones, build, caché, etc.)
2. Cómo verificar que funcionó (smoke tests específicos del cambio)
3. Plan de rollback

## Observaciones fuera de alcance
(problemas preexistentes que vi, sin mezclarlos con los bloqueantes)

## Lo que no pude revisar
(archivos no vistos, entornos sin acceso, supuestos hechos)
```

Criterios de severidad:
- **Bloqueante**: pérdida de datos, fallo de seguridad (autorización ausente, SQL injection, secretos expuestos, debug activo), error que rompe una función principal, migración irreversible sin respaldo, build que falla.
- **Importante**: bug probable en casos límite, N+1 en pantallas con muchos datos, falta de validación, falta de pruebas en lógica crítica (dinero, stock, permisos), manejo de errores ausente.
- **Menor**: estilo, nombres, duplicación, comentarios, refactors opcionales.

### 7. Si el usuario pide corregir
Corrige primero los bloqueantes, muestra el diff de cada corrección y vuelve a ejecutar las verificaciones afectadas. No hagas refactors no pedidos dentro de una revisión: amplían el riesgo justo antes de producción.

## Principios

- **Proporcionalidad**: la profundidad de la revisión depende del radio de impacto del cambio. No audites lo que no cambió ni fue afectado.
- **Cada hallazgo debe ser accionable**: archivo, línea, motivo y solución. Evita observaciones vagas como "mejorar seguridad".
- **Prioriza por impacto en producción**, no por gusto estético. Un informe con 40 observaciones menores y un bloqueante enterrado es un mal informe: el bloqueante va primero.
- **Distingue hecho de suposición**. Si no puedes confirmar algo (por ejemplo cómo está configurado el servidor), márcalo como "verificar" en lugar de afirmarlo.
- **Piensa en datos reales de producción**: más volumen, usuarios con roles distintos, datos antiguos que no cumplen las reglas nuevas, concurrencia.
- **Todo cambio de esquema se asume irreversible** hasta demostrar lo contrario.
- Sé honesto cuando el cambio está bien: un 🟢 con pocas observaciones es un resultado válido.

## Proyectos con skills específicos
Si el proyecto es "American Giana" y existen los skills `backend-module-review` o `admin-module-review`, úsalos para auditar a fondo un módulo concreto; este skill se centra en **decidir si los cambios actuales están listos para producción**, no en auditar módulos completos.
