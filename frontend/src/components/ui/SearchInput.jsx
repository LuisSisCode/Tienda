import React from 'react';
import { Search, X } from 'lucide-react';

/**
 * Reusable Search Input Component
 * 
 * @param {Object} props
 * @param {string} props.value - Controlled input text value
 * @param {Function} props.onChange - Input change callback `(value: string) => void`
 * @param {string} [props.placeholder='Buscar...'] - Input placeholder
 * @param {Function} [props.onClear] - Clear button callback
 * @param {string} [props.className=''] - Custom container classes
 * @param {boolean} [props.disabled=false] - Disabled state
 */
const SearchInput = ({
  value = '',
  onChange,
  placeholder = 'Buscar...',
  onClear,
  className = '',
  disabled = false,
  ...props
}) => {
  const handleClear = () => {
    if (onChange) onChange('');
    if (onClear) onClear();
  };

  return (
    <div className={`relative w-full ${className}`}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" size={15} />
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange && onChange(e.target.value)}
        className="w-full pl-10 pr-9 py-2 bg-white border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 font-semibold transition-all placeholder-neutral-400 shadow-sm disabled:bg-neutral-50 disabled:cursor-not-allowed"
        placeholder={placeholder}
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-0.5 rounded-full hover:bg-neutral-100 transition-all cursor-pointer"
          title="Limpiar búsqueda"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};

export default SearchInput;
