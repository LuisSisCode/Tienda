import React from 'react';
import TarjetaProducto from './TarjetaProducto';

/**
 * Grilla Multi-Fila de Productos (Página de Catálogo Dedicada):
 * - 4 columnas en desktop (lg / xl), 3 en pantallas medianas y 2 en móviles.
 * - Espaciado constante de 20px (gap-x-5 gap-y-8).
 */
export default function GrillaProductos({ productos = [] }) {
  return (
    <div className="grid grid-cols-2 min-[540px]:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-8">
      {productos.map((producto) => (
        <TarjetaProducto key={producto.id} producto={producto} />
      ))}
    </div>
  );
}