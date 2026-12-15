# Referencia: Flujos de Carrito, Checkout y Conversión a WhatsApp

Esta referencia documenta las reglas de negocio, persistencia de estado y validaciones para los flujos de compra y alquiler en Gianna Fashion Store.

---

## 1. Ciclo de Vida del Carrito (`useCarrito` / `carrito.js`)

El carrito de compras debe mantener consistencia de estado reactivo y persistencia local:

### Estructura de Ítem del Carrito:
```javascript
{
  id: 1094,                    // ID único del producto base
  codigoBarra: 'P956637027',   // Código de barra/SKU de la variante o pieza única
  nombre: 'Vestido de encaje', // Nombre de la prenda
  categoria: 'Ropa Brasilera', // Categoría principal
  foto: 'https://...',         // URL de foto optimizada
  precio: 400.00,              // Precio unitario aplicado (según modalidad)
  cantidad: 1,                 // Cantidad solicitada (>= 1)
  talla: 'M',                  // Talla seleccionada (o 'Única')
  color: 'Negro',              // Color seleccionado (o null)
  tipo: 'variante',            // 'variante' (stock) | 'pieza' (pieza única)
  idPieza: null,               // ID de pieza si aplica
  idVariante: 238,             // ID de variante si aplica
  modalidad: 'compra'          // 'compra' | 'alquiler'
}
```

### Reglas de Validación del Carrito:
1. **Identificador único de línea**: Dos ítems con el mismo `id` pero diferente `talla`, `color`, `codigoBarra` o `modalidad` deben coexistir como líneas independientes en el carrito.
2. **Control de cantidades**: Los botones `[-]` y `[+]` no deben permitir cantidades menores a 1. El botón `[-]` en cantidad 1 o el botón de papelera debe eliminar el ítem previa confirmación o interacción fluida.
3. **Piezas únicas**: Si `tipo === 'pieza'` (pieza única de alquiler/venta), la cantidad máxima permitida debe ser `1`.

---

## 2. Flujo de Checkout (`CheckoutForm.jsx`)

El formulario de checkout recopila los datos mínimos indispensables para concretar el despacho sin fricción:

### Campos Requeridos:
- **Nombre completo** (`nombre`): Mínimo 3 caracteres, obligatorio.
- **Teléfono / WhatsApp** (`telefono`): Mínimo 7 dígitos, obligatorio para coordinar entrega.
- **Destino de entrega** (`destino`): Ciudad, zona o dirección, obligatorio.
- **Método de pago** (`metodoPago`): `'efectivo'` o `'qr'` (QR Simple), obligatorio.
- **Correo electrónico** (`correo`): Opcional.

### Reglas de Envío y Transición:
- Al pulsar **"Finalizar pedido"**, el sistema debe validar los datos en el cliente. Si son válidos:
  1. Construye el objeto de pedido estructurado.
  2. Transfiere el estado a `/pedido-confirmado` usando `react-router` (`navigate('/pedido-confirmado', { state: { pedido } })`).
  3. En la pantalla `/pedido-confirmado`, la clienta visualiza el resumen final y presiona **"Enviar pedido por WhatsApp"**, abriendo la conversación con el mensaje completo pre-llenado.

---

## 3. Formato del Mensaje de WhatsApp (`whatsapp.js`)

El mensaje enviado a la tienda debe ser claro, estructurado y fácil de procesar para el equipo de ventas:

```text
Hola Gianna Fashion Store 👗
Nuevo pedido web

Productos
• [Nombre de prenda] [Cód: [código]] (Talla: [talla]) (Color: [color]) ×[cantidad] — Bs [subtotal]

Subtotal: Bs [monto]
Total: Bs [monto] (envío a coordinar)

Datos del cliente
Nombre: [Nombre]
Teléfono: [Teléfono]
Correo: [Correo] (solo si fue provisto)
Envío a: [Destino]
Pago: [Efectivo / QR Simple]

Pedido registrado en el sitio — confirmar con la clienta.
```

### Checklist de Integridad de WhatsApp:
- [ ] Enlace codificado con `encodeURIComponent` para preservar saltos de línea y emojis.
- [ ] Número destino configurado en `SITE.telefono` con prefijo internacional (`591...`).
- [ ] Opciones de apertura en pestaña nueva segura (`target="_blank" rel="noopener noreferrer"`).
