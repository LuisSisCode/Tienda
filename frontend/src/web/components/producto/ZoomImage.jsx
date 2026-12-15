import React, { useState, useRef } from 'react';

/**
 * Componente ZoomImage para imágenes de producto en detalle:
 * - Efecto de lupa/zoom en tiempo real siguiendo el cursor del mouse.
 * - Activo únicamente en pantallas desktop con puntero fino (lg: / hover: hover).
 * - En dispositivos móviles y táctiles se renderiza la imagen normal.
 */
export default function ZoomImage({
  src,
  alt = '',
  zoomLevel = 2.5,
  className = '',
  imgClassName = '',
}) {
  const [isHovering, setIsHovering] = useState(false);
  const [bgPos, setBgPos] = useState('50% 50%');
  const containerRef = useRef(null);

  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const { left, top, width, height } = containerRef.current.getBoundingClientRect();
    if (width === 0 || height === 0) return;

    // Calcular la posición relativa en porcentaje (0% a 100%) dentro del contenedor
    const x = Math.max(0, Math.min(100, ((e.clientX - left) / width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - top) / height) * 100));
    setBgPos(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
  };

  if (!src) return null;

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onMouseMove={handleMouseMove}
      className={`relative w-full h-full overflow-hidden select-none ${
        isHovering ? 'lg:cursor-zoom-in' : 'lg:cursor-pointer'
      } ${className}`}
    >
      {/* Imagen base para vista normal en mobile y desktop sin hover */}
      <img
        src={src}
        alt={alt}
        className={`w-full h-full object-cover object-top transition-opacity duration-200 ${
          isHovering ? 'lg:opacity-0' : 'opacity-100'
        } ${imgClassName}`}
      />

      {/* Overlay de Zoom (Solo visible en Desktop cuando el mouse pasa por encima) */}
      <div
        className={`hidden lg:block absolute inset-0 z-10 pointer-events-none transition-opacity duration-200 ${
          isHovering ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          backgroundImage: `url("${src}")`,
          backgroundSize: `${zoomLevel * 100}%`,
          backgroundPosition: bgPos,
          backgroundRepeat: 'no-repeat',
        }}
      />
    </div>
  );
}
