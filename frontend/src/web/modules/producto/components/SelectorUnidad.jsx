import React, { useState, useEffect, useMemo } from 'react';
import { ShoppingCart, Check } from 'lucide-react';
import { useCarrito } from '@/web/hooks/useCarrito';
import { formatearBs } from '@/web/lib/catalogo';

/**
 * Componente SelectorUnidad:
 * - Maneja el precio único prominente (sin duplicados, con soporte de "Desde" si hay precios distintos y variantes).
 * - Renderiza el selector de tallas (botones rectangulares S, M, L, XL).
 * - Renderiza el selector de colores (círculos de color con codigoHex).
 * - Selector de modalidad (Compra / Alquiler) y botón principal "AÑADIR AL CARRITO".
 */
export default function SelectorUnidad({ product, opciones = [], tipoTalla = 'Talle' }) {
  const { agregar } = useCarrito();

  const opcionesDirectasExistentes = Array.isArray(opciones) && opciones.length > 0;

  // 1. Obtener todas las tallas únicas disponibles
  const tallasDirectas = useMemo(() => {
    if (!opcionesDirectasExistentes) return [];
    return Array.from(new Set(opciones.map((o) => o.talla).filter(Boolean)));
  }, [opcionesDirectasExistentes, opciones]);

  // Si no hay tallas especificadas en las opciones del backend, ofrecer tallas estándar por defecto
  const tallas = useMemo(() => {
    if (tallasDirectas.length > 0) return tallasDirectas;
    return ['S', 'M', 'L', 'XL'];
  }, [tallasDirectas]);

  // 2. Estados de selección
  const [tallaSeleccionada, setTallaSeleccionada] = useState(() => {
    return tallas[0] || 'S';
  });

  const [colorSeleccionado, setColorSeleccionado] = useState(null);
  const [modalidad, setModalidad] = useState('compra'); // 'compra' | 'alquiler'
  const [mostrarAvisoCompra, setMostrarAvisoCompra] = useState(false);
  const [agregadoAnim, setAgregadoAnim] = useState(false);

  // Update tallaSeleccionada si tallas cambia
  useEffect(() => {
    if (tallas.length > 0 && !tallas.includes(tallaSeleccionada)) {
      setTallaSeleccionada(tallas[0]);
    }
  }, [tallas, tallaSeleccionada]);

  // 3. Obtener opciones para la talla elegida
  const opcionesDeTalla = useMemo(() => {
    if (!tallaSeleccionada || !opcionesDirectasExistentes) return [];
    return opciones.filter((o) => o.talla === tallaSeleccionada);
  }, [tallaSeleccionada, opcionesDirectasExistentes, opciones]);

  // 4. ¿Esta talla tiene colores asignados?
  const tieneColoresParaTalla = useMemo(() => {
    return opcionesDeTalla.some((o) => o.color !== null && o.color !== undefined);
  }, [opcionesDeTalla]);

  // 5. Todos los colores únicos de todo el producto (excluyendo null)
  const todosLosColores = useMemo(() => {
    if (!opcionesDirectasExistentes) return [];
    return Array.from(new Set(opciones.map((o) => o.color).filter(Boolean)));
  }, [opcionesDirectasExistentes, opciones]);

  // 6. Colores disponibles en la talla seleccionada
  const coloresDisponiblesParaTalla = useMemo(() => {
    return new Set(opcionesDeTalla.map((o) => o.color).filter(Boolean));
  }, [opcionesDeTalla]);

  // Mapa de color a código hexadecimal
  const colorMap = useMemo(() => {
    const map = {};
    if (opcionesDirectasExistentes) {
      opciones.forEach((o) => {
        if (o.color) {
          map[o.color] = o.codigoHex;
        }
      });
    }
    return map;
  }, [opcionesDirectasExistentes, opciones]);

  // 7. Cambiar de talla
  const handleTallaChange = (nuevaTalla) => {
    setTallaSeleccionada(nuevaTalla);
    if (opcionesDirectasExistentes) {
      const nuevasOpciones = opciones.filter((o) => o.talla === nuevaTalla);
      const nuevosColores = new Set(nuevasOpciones.map((o) => o.color).filter(Boolean));
      const tieneColores = nuevasOpciones.some((o) => o.color !== null);

      if (!tieneColores) {
        setColorSeleccionado(null);
      } else if (colorSeleccionado && !nuevosColores.has(colorSeleccionado)) {
        setColorSeleccionado(null);
      }
    }
  };

  // 8. Unidad resuelta
  const unidadResuelta = useMemo(() => {
    if (opcionesDirectasExistentes) {
      const encontrada = opciones.find((o) => {
        if (o.talla && o.talla !== tallaSeleccionada) return false;
        if (o.color === null || o.color === undefined) {
          return colorSeleccionado === null;
        }
        return o.color === colorSeleccionado;
      });
      if (encontrada) return encontrada;
    }

    return {
      tipo: 'producto',
      idPieza: null,
      idVariante: null,
      talla: tallaSeleccionada,
      color: colorSeleccionado,
      precioVenta: product?.precioVenta || 0,
      precioAlquiler: product?.precioAlquiler || null,
      permiteAlquiler: Boolean(product?.permiteAlquiler),
    };
  }, [tallaSeleccionada, colorSeleccionado, opciones, opcionesDirectasExistentes, product]);

  // 9. Lógica para forzar compra si la talla elegida no permite alquiler
  useEffect(() => {
    if (unidadResuelta && !unidadResuelta.permiteAlquiler && modalidad === 'alquiler') {
      setModalidad('compra');
      setMostrarAvisoCompra(true);
    } else if (unidadResuelta && unidadResuelta.permiteAlquiler) {
      setMostrarAvisoCompra(false);
    } else if (!unidadResuelta) {
      setMostrarAvisoCompra(false);
    }
  }, [unidadResuelta, modalidad]);

  // 10. Precio mínimo base
  const precioVentaMinimo = useMemo(() => {
    if (opcionesDirectasExistentes) {
      const precios = opciones
        .map((o) => o.precioVenta)
        .filter((p) => p !== null && p !== undefined);
      if (precios.length > 0) return Math.min(...precios);
    }
    return product?.precioVenta || 0;
  }, [opciones, opcionesDirectasExistentes, product]);

  // 11. ¿Existen precios de venta diferentes entre variantes?
  const preciosVentaDiferentes = useMemo(() => {
    if (!opcionesDirectasExistentes || opciones.length <= 1) return false;
    const primerPrecio = opciones[0].precioVenta;
    return opciones.some((o) => o.precioVenta !== primerPrecio);
  }, [opcionesDirectasExistentes, opciones]);

  // 12. ¿El producto permite alquiler?
  const productoPermiteAlquiler = useMemo(() => {
    if (opcionesDirectasExistentes) {
      return opciones.some((o) => o.permiteAlquiler);
    }
    return Boolean(product?.permiteAlquiler);
  }, [opcionesDirectasExistentes, opciones, product]);

  // 13. ¿El producto tiene descuento?
  const tieneDescuento =
    product?.precioOriginal &&
    Number(product.precioOriginal) > Number(product?.precioVenta || precioVentaMinimo);

  const alAgregarAlCarrito = () => {
    const precioFinal =
      modalidad === 'alquiler'
        ? (unidadResuelta?.precioAlquiler || product?.precioAlquiler || product?.precioVenta)
        : (unidadResuelta?.precioVenta || product?.precioVenta);

    agregar({
      id: product.id,
      codigoBarra: unidadResuelta?.codigoBarra || product?.codigoBarras || product?.codigoBarra || null,
      nombre: product.nombre,
      categoria: product.categoria,
      foto: product.imagen || (product.fotos && product.fotos[0]?.url),
      precio: precioFinal,
      talla: tallaSeleccionada,
      color: colorSeleccionado,
      tipo: unidadResuelta?.tipo || 'producto',
      idPieza: unidadResuelta?.idPieza || null,
      idVariante: unidadResuelta?.idVariante || null,
      modalidad: modalidad,
    });

    setAgregadoAnim(true);
    setTimeout(() => setAgregadoAnim(false), 1800);
  };

  return (
    <div className="mt-4 font-sans">
      {/* ── 1. PRECIO PROMINENTE ÚNICO (Sin duplicaciones) ───────────────────────── */}
      <div className="mb-6 border-b border-cobre/15 pb-4">
        <div className="flex items-baseline flex-wrap gap-2.5">
          {/* Mostrar "Desde" ÚNICAMENTE si no hay variante elegida Y existen precios diferentes */}
          {!tallaSeleccionada && preciosVentaDiferentes && (
            <span className="text-xs uppercase font-medium tracking-wider text-muted-strong font-sans">
              Desde
            </span>
          )}

          {/* Precio Original Tachado si hay Descuento */}
          {tieneDescuento && (
            <span className="text-base sm:text-lg font-normal text-muted line-through font-sans">
              {formatearBs(product.precioOriginal)}
            </span>
          )}

          {/* Precio Final (Único) */}
          <span
            className={`text-2xl sm:text-3xl font-bold font-sans tracking-tight ${
              tieneDescuento ? 'text-brand' : 'text-charcoal'
            }`}
          >
            {formatearBs(
              unidadResuelta
                ? modalidad === 'alquiler'
                  ? (unidadResuelta.precioAlquiler || product?.precioAlquiler || product?.precioVenta)
                  : (unidadResuelta.precioVenta || product?.precioVenta)
                : precioVentaMinimo
            )}
          </span>

          {unidadResuelta && productoPermiteAlquiler && (
            <span className="text-xs font-bold uppercase tracking-wider text-cobre ml-1">
              ({modalidad})
            </span>
          )}
        </div>
      </div>

      {/* ── 2. SELECTOR DE TALLE (Botones rectangulares S, M, L, XL) ────────────── */}
      <div className="mt-6">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-charcoal">
            {tipoTalla.toUpperCase()}:{' '}
            <span className="text-cobre font-semibold">{tallaSeleccionada}</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {tallas.map((talla) => {
            const seleccionada = tallaSeleccionada === talla;
            return (
              <button
                key={talla}
                type="button"
                onClick={() => handleTallaChange(talla)}
                className={`h-10 min-w-11 px-3.5 flex items-center justify-center text-xs font-bold uppercase tracking-wider border transition-all cursor-pointer rounded-xs ${
                  seleccionada
                    ? 'border-brand bg-brand text-white shadow-xs scale-105'
                    : 'border-cobre/30 bg-surface-alt text-charcoal hover:border-brand hover:text-brand'
                }`}
              >
                {talla}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 3. SELECTOR DE COLOR ──────────────────────────────────────────────── */}
      {todosLosColores.length > 0 && tieneColoresParaTalla && (
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-charcoal">
              COLOR:{' '}
              <span className="text-muted-strong font-normal">
                {colorSeleccionado || 'Selecciona uno'}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {todosLosColores.map((color) => {
              const hex = colorMap[color];
              const disponible = coloresDisponiblesParaTalla.has(color);
              const esActivo = colorSeleccionado === color;

              return (
                <button
                  key={color}
                  type="button"
                  disabled={!disponible}
                  onClick={() => setColorSeleccionado(color)}
                  title={color + (!disponible ? ' (No disponible)' : '')}
                  style={{ backgroundColor: hex || '#e5e7eb' }}
                  className={`h-7 w-7 rounded-full border transition-all cursor-pointer ${
                    esActivo
                      ? 'ring-2 ring-brand ring-offset-2 scale-110'
                      : 'border-cobre/30 hover:scale-105'
                  } ${!disponible ? 'opacity-25 cursor-not-allowed pointer-events-none' : ''}`}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ── 4. MODALIDAD COMPRA / ALQUILER ────────────────────────────────────── */}
      {productoPermiteAlquiler && (
        <div className="mt-6">
          <span className="text-xs font-bold uppercase tracking-wider text-charcoal block mb-2.5">
            MODALIDAD DE ADQUISICIÓN
          </span>
          <div className="flex gap-2 max-w-xs">
            <button
              type="button"
              onClick={() => setModalidad('compra')}
              className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer rounded-xs ${
                modalidad === 'compra'
                  ? 'border-brand bg-brand text-white'
                  : 'border-cobre/30 bg-surface-alt text-charcoal hover:border-brand hover:text-brand'
              }`}
            >
              Compra
            </button>
            <button
              type="button"
              disabled={unidadResuelta && !unidadResuelta.permiteAlquiler}
              onClick={() => setModalidad('alquiler')}
              className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer rounded-xs disabled:opacity-30 disabled:cursor-not-allowed ${
                modalidad === 'alquiler'
                  ? 'border-brand bg-brand text-white'
                  : 'border-cobre/30 bg-surface-alt text-charcoal hover:border-brand hover:text-brand'
              }`}
            >
              Alquiler
            </button>
          </div>

          {mostrarAvisoCompra && (
            <p className="mt-2 text-xs text-brand font-medium">
              Esta combinación solo está disponible para venta directa.
            </p>
          )}
        </div>
      )}

      {/* ── 5. BOTÓN PRINCIPAL (Añadir al Carrito) ────────────────────────────── */}
      <div className="mt-8">
        <button
          type="button"
          onClick={alAgregarAlCarrito}
          className={`w-full py-4 px-6 text-sm font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer rounded-xs select-none active:scale-[0.99] ${
            agregadoAnim
              ? 'bg-cobre text-white'
              : 'bg-brand hover:bg-brand-dark text-white shadow-md'
          }`}
        >
          {agregadoAnim ? (
            <>
              <Check size={16} />
              <span>¡Añadido al carrito!</span>
            </>
          ) : (
            <>
              <ShoppingCart size={16} />
              <span>
                {modalidad === 'alquiler' ? 'Reservar Alquiler' : 'Añadir al Carrito'}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
