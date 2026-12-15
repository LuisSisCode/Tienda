# Reglas de Negocio del Dominio "Caja / Arqueo"

Referencia de las fórmulas y separaciones de flujo correctas. Úsala como
"fuente de verdad" para distinguir un bug real de un diseño intencional al
auditar código de Caja. Si el sistema que estás revisando usa nombres de
campo distintos, mapea conceptualmente antes de comparar.

## 1. Principio fundamental: separación de flujos

El dinero que pasa por una caja tiene tres naturalezas distintas que NO deben
mezclarse en un mismo cálculo o categoría de UI:

| Naturaleza | Ejemplos | ¿Es tuyo? | ¿Cuenta como facturación? | ¿Debe estar físico en gaveta? |
|---|---|---|---|---|
| Ingreso real del negocio | Ventas, Alquileres (efectivo) | Sí | Sí | Sí (si fue en efectivo) |
| Custodia temporal de terceros | Garantías/depósitos recibidos | No | No | Sí, hasta devolverla |
| Reversión de ingreso | Anulación de venta, devolución | N/A (resta) | Resta de facturación | Sale de gaveta |
| Dinero digital | QR, transferencia, tarjeta | Sí | Sí | No (va a banco, no a gaveta) |

Si el código o la UI tratan una garantía como si fuera una venta más (mismo
signo, misma categoría, sin diferenciar), es un hallazgo de "Lógica de
negocio" — reportarlo aunque no sea una vulnerabilidad de seguridad clásica,
porque puede llevar a que el negocio "gaste" dinero que en realidad debe a un
cliente.

## 2. Los 4 cálculos que deben existir

### Cálculo 1 — Esperado en Gaveta (físico a contar)

```
Esperado en Gaveta = Base Inicial
                    + Ventas Efectivo
                    + Alquileres Efectivo
                    + Garantías Recibidas
                    - Retiros/Devoluciones
```

Es la cifra que el cajero debe encontrar físicamente en el cajón. Incluye
garantías (están físicamente ahí) pero eso no las convierte en ingreso.

### Cálculo 2 — Total Facturado del turno

```
Total Facturado = Total Ventas (Efectivo + QR + Tarjeta)
                 + Total Alquileres (Efectivo + QR + Tarjeta)
```

**No debe incluir**: Base Inicial (no es venta), Garantías (custodia, no
ingreso), ni Retiros por anulación (la anulación ya resta del total de
ventas/alquileres directamente, no es una resta aparte de "facturación
general" — revisar que no se esté restando dos veces).

Si al auditar encuentras que el campo `total_facturado` en la BD o en el
cálculo del frontend suma garantías, es un bug de lógica de negocio real, no
solo un problema visual.

### Cálculo 3 — Cobros Digitales

```
Total Digital = Ventas QR + Ventas Tarjeta + Alquileres QR
```

Va directo a cuenta bancaria, nunca debe sumarse a "Esperado en Gaveta".
Revisar que el código no mezcle accidentalmente `metodo_pago = 'qr'` con
`metodo_pago = 'efectivo'` en el mismo agregado.

### Cálculo 4 — Flujo Total del turno

```
Flujo Total = Esperado en Gaveta + Total Digital
```

Es solo informativo (recursos totales administrados), no debe usarse para el
arqueo físico.

## 3. Arqueo (cierre real)

```
Diferencia de Arqueo = Monto Real Contado - Monto Esperado (Cálculo 1)
```

- `Diferencia == 0` → caja cuadrada.
- `Diferencia > 0` → sobrante.
- `Diferencia < 0` → faltante.

Puntos a auditar aquí:
- ¿El monto esperado se congela en el momento del cierre (snapshot), o se
  recalcula dinámicamente después? Si se recalcula después de cerrar, un
  movimiento tardío podría alterar retroactivamente un cierre ya auditado —
  esto es un hallazgo de integridad de datos.
- ¿Existe protección para que un cierre ya confirmado (`estado = 'cerrada'`)
  no pueda editarse ni sus movimientos asociados modificarse? Debe ser
  inmutable una vez cerrado, salvo un flujo explícito de "corrección con
  auditoría" (nuevo registro, no edición del original).

## 4. Tipos de movimiento que deben diferenciarse

Un error común es agrupar todo bajo un genérico "INGRESO"/"RETIRO" sin
sub-tipo. Deben existir como mínimo estas categorías distinguibles en el
modelo de datos (no solo en el label de la UI):

- `venta_efectivo`, `venta_digital`
- `alquiler_efectivo`, `alquiler_digital`
- `garantia_recibida` (custodia, entra)
- `garantia_devuelta` (custodia, sale — **no es lo mismo que una anulación**)
- `anulacion_venta` / `anulacion_alquiler` (reversión de ingreso real, sí
  afecta facturación)
- `retiro_manual` (ej. gastos operativos, no relacionado a venta ni garantía)
- `ingreso_manual` (inyección de efectivo fuera de venta)

Si "devolución de garantía" y "anulación de venta" comparten el mismo tipo en
la tabla de movimientos, repórtalo: impide auditar correctamente cuánto se
perdió por anulaciones vs. cuánto era simplemente devolver depósitos que no
eran ingreso.

## 5. Saldo de garantías pendiente (entre turnos)

Las garantías no siempre se devuelven en el mismo turno en que se reciben.
Debe existir (o el sistema debe soportar) un saldo acumulado de "garantías en
custodia" que persista entre cierres de caja — no solo un movimiento aislado
por turno. Si el sistema resetea o pierde ese saldo al cerrar caja, es un
hallazgo importante: nadie podría saber cuánto dinero de clientes sigue
"atrapado" en la gaveta de turnos anteriores.

Al auditar, verifica:
- ¿Hay una tabla o campo que trackee garantías activas (recibida pero no
  devuelta) de forma persistente, independiente del turno/caja?
- ¿La apertura de un nuevo turno considera ese saldo pendiente como parte
  de la "Base Inicial esperada", o el nuevo cajero solo ve el monto físico
  sin saber cuánto de eso es custodia heredada?

## 6. Concurrencia y multi-cajero

- ¿Puede haber dos turnos "abierta" simultáneos para la misma caja física?
  Debería impedirse a nivel de base de datos (constraint o lock), no solo
  validación en el controlador.
- ¿Los movimientos (venta, retiro, etc.) quedan asociados al turno activo
  correcto incluso si hay una condición de carrera entre "cerrar caja" y
  "registrar venta" casi simultáneos?
