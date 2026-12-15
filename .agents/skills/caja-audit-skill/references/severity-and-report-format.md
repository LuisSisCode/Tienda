# Niveles de Severidad y Formato de Reporte

## Niveles de severidad

Usa estos 5 niveles de forma consistente en todos los reportes de esta
skill:

- **🔴 Crítico** — pérdida directa de dinero, bypass de autorización, o
  corrupción de datos financieros posible sin necesidad de credenciales
  privilegiadas. Ej: cualquier usuario autenticado puede cerrar la caja de
  otro cajero; el backend confía en un monto que manda el frontend.
- **🟠 Alto** — requiere condiciones específicas pero explotable de forma
  realista (rol comprometido, condición de carrera reproducible, XSS
  almacenado en campo usado por varios usuarios). Ej: falta `lockForUpdate`
  permitiendo doble cierre con doble clic rápido.
- **🟡 Medio** — problema real pero de menor impacto o más difícil de
  explotar, o un bug de lógica de negocio que no es "seguridad" pero sí
  afecta la integridad contable. Ej: garantías mezcladas con facturación en
  el cálculo de "Total Facturado".
- **🔵 Bajo** — buena práctica no seguida, endurecimiento defensivo, o
  hallazgo que no representa un ataque directo pero reduce la superficie de
  riesgo. Ej: token en localStorage sin XSS demostrado en el resto de la
  app.
- **⚪ Mejora** — no es un problema de seguridad ni de lógica, es una
  sugerencia de calidad/mantenibilidad (ej. falta de tipado, código
  duplicado). Inclúyelo al final, separado, para no diluir los hallazgos
  reales.

## Formato del reporte

Estructura sugerida (en markdown, en el chat o como artifact/archivo si es
extenso — más de ~15 hallazgos, generar como archivo .md es preferible a
saturar el chat):

```
# Auditoría de Módulo de Caja — [nombre del proyecto]
Fecha: [fecha]
Alcance: [qué archivos/áreas se revisaron]

## Resumen Ejecutivo
[3-5 líneas: cuántos hallazgos por severidad, cuál es el riesgo #1,
recomendación general de prioridad]

## Hallazgos

### 🔴 CRIT-1: [título corto y claro]
**Dónde:** `app/Http/Controllers/CajaController.php`, método `cerrar()`, línea ~42
**Problema:** [descripción concreta]
**Impacto:** [qué puede pasar en la práctica, con un ejemplo]
**Cómo corregirlo:**
```php
[código de ejemplo del fix]
```

### 🟠 HIGH-1: ...
[mismo formato]

## Hallazgos de lógica de negocio (no necesariamente "seguridad")
[usar los mismos niveles de severidad pero puede aclararse que son de
integridad contable en vez de explotación técnica]

## Mejoras sugeridas (⚪)
[lista corta, sin el mismo detalle exhaustivo]

## Próximos pasos recomendados
[ej: "corregir los 2 críticos antes de deploy a producción", "agregar tests
de regresión para el cálculo de Esperado en Gaveta"]
```

## Reglas de tono para el reporte

- No exageres severidad para sonar más impresionante — un hallazgo Medio
  presentado como Crítico erosiona la confianza en el resto del reporte.
- Si algo es ambiguo (podría ser intencional del negocio), dilo así en vez
  de asumir que es un bug: "Esto podría ser intencional si [contexto], pero
  si no lo es, representa un riesgo de [X]."
- Prioriza siempre lo que un atacante o un error humano común explotaría
  primero, no lo que es más fácil de encontrar o más interesante técnicamente.
- Si el usuario pidió explícitamente "rápido" (revisión rápida, no
  exhaustiva), limita el reporte a Críticos y Altos únicamente, y ofrécele
  hacer una segunda pasada más profunda si la quiere — no le des un
  documento de 40 páginas cuando pidió algo rápido.
