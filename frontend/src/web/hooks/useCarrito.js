import { useEffect, useSyncExternalStore } from 'react';
import * as carrito from '@/web/lib/carrito';

export function useCarrito() {
  const estado = useSyncExternalStore(
    carrito.subscribe,
    carrito.getSnapshot,
    carrito.getServerSnapshot
  );

  useEffect(() => {
    carrito.hidratar();
  }, []);

  return {
    items: estado.items,
    abierto: estado.abierto,
    cantidad: carrito.cantidadTotal(estado.items),
    total: carrito.totalCompras(estado.items),
    claveItem: carrito.claveItem,
    agregar: carrito.agregar,
    quitar: carrito.quitar,
    cambiarCantidad: carrito.cambiarCantidad,
    vaciar: carrito.vaciar,
    abrir: carrito.abrirPanel,
    cerrar: carrito.cerrarPanel,
    linkPedido: (telefono) => carrito.linkPedido(estado.items, telefono),
  };
}

export default useCarrito;
