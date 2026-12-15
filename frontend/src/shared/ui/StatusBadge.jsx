import React from 'react';

/**
 * StatusBadge Component
 * Displays system status pills mapped to standard visual tokens.
 * 
 * @param {Object} props
 * @param {string} props.status - Status key (e.g. 'activo', 'inactivo', 'stock_bajo', 'disponible', 'alquilado', 'pieza_unica')
 * @param {string} [props.label] - Optional custom display label
 * @param {'sm' | 'md'} [props.size='sm'] - Badge size
 * @param {string} [props.className=''] - Custom Tailwind CSS classes
 */
const StatusBadge = ({
  status = '',
  label,
  size = 'sm',
  className = '',
  ...props
}) => {
  const normalized = String(status).toLowerCase().trim();

  const configs = {
    activo: { variant: 'bg-emerald-100 text-emerald-800 border-emerald-200', text: 'Activo' },
    inactivo: { variant: 'bg-rose-100 text-rose-800 border-rose-200', text: 'Inactivo' },
    stock_bajo: { variant: 'bg-rose-50 text-rose-700 border-rose-200', text: 'Stock Bajo' },
    disponible: { variant: 'bg-emerald-100 text-emerald-800 border-emerald-200', text: 'Disponible' },
    alquilado: { variant: 'bg-sky-100 text-sky-800 border-sky-200', text: 'Alquilado' },
    alquilada: { variant: 'bg-sky-100 text-sky-800 border-sky-200', text: 'Alquilada' },
    mantenimiento: { variant: 'bg-amber-100 text-amber-800 border-amber-200', text: 'Mantenimiento' },
    pieza_unica: { variant: 'bg-purple-100 text-purple-800 border-purple-200', text: 'P. Única' },
    stock: { variant: 'bg-neutral-100 text-neutral-800 border-neutral-200', text: 'Stock General' },
    vendido: { variant: 'bg-rose-100 text-rose-800 border-rose-200', text: 'Vendido' },
    vendida: { variant: 'bg-rose-100 text-rose-800 border-rose-200', text: 'Vendida' },
    baja: { variant: 'bg-neutral-200 text-neutral-800 border-neutral-300', text: 'Baja' },
    agotado: { variant: 'bg-rose-100 text-rose-800 border-rose-200', text: 'Agotado' },
  };

  const currentConfig = configs[normalized] || {
    variant: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    text: status || 'General'
  };

  const displayText = label || currentConfig.text;
  const sizeStyles = size === 'sm' ? 'text-[9px] px-2 py-0.5' : 'text-xs px-2.5 py-1';

  return (
    <span 
      className={`inline-flex items-center font-extrabold rounded-full border uppercase tracking-wider ${currentConfig.variant} ${sizeStyles} ${className}`}
      {...props}
    >
      {displayText}
    </span>
  );
};

export default StatusBadge;
