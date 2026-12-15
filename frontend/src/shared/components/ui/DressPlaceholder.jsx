import React from 'react';

/**
 * Componente de Placeholder Neutro y consistente para la tienda de alquiler de vestidos (American Giana).
 * Fondo: #F3F4F6 (gris claro neutro)
 * Gráfico: Silueta elegante de vestido en gris medio.
 * NUNCA muestra íconos decorativos de hojas ni elementos ajenos al rubro.
 */
const DressPlaceholder = ({ className = "w-full h-full", iconSize = 40, showLabel = true, labelText = "SIN FOTO" }) => {
  return (
    <div 
      className={`bg-[#F3F4F6] flex flex-col items-center justify-center text-neutral-400 select-none ${className}`}
      style={{ backgroundColor: '#F3F4F6' }}
    >
      <svg 
        width={iconSize} 
        height={iconSize} 
        viewBox="0 0 64 64" 
        fill="currentColor"
        className="text-neutral-400 opacity-70 transition-opacity group-hover:opacity-90"
      >
        {/* Silueta de Vestido Elegante / Dress Silhouette */}
        <path d="M32 6 C30 6 28.5 7.5 28.5 9.5 C28.5 11.2 29.8 12.5 31 14.5 L24 20 L27 32 L20 54 L44 54 L37 32 L40 20 L33 14.5 C34.2 12.5 35.5 11.2 35.5 9.5 C35.5 7.5 34 6 32 6 Z M32 8 C32.8 8 33.5 8.7 33.5 9.5 C33.5 10.6 32.2 11.8 31.2 13.2 C30.2 11.8 28.9 10.6 28.9 9.5 C28.9 8.7 29.6 8 32 8 Z" />
      </svg>
      {showLabel && (
        <span className="text-[9px] font-bold text-neutral-400 mt-1 uppercase tracking-widest leading-none">
          {labelText}
        </span>
      )}
    </div>
  );
};

export default DressPlaceholder;
