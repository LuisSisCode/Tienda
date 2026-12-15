import React from 'react';
import { Filter } from 'lucide-react';

/**
 * Reusable Filter Dropdown Select Component
 * 
 * @param {Object} props
 * @param {string | number} props.value - Selected value
 * @param {Function} props.onChange - Change handler `(value) => void`
 * @param {Array<{ value: string | number, label: string }>} [props.options=[]] - List of dropdown options
 * @param {string} [props.placeholder='Todos'] - Default placeholder option label
 * @param {string} [props.label] - Optional label above dropdown
 * @param {React.ComponentType} [props.icon] - Optional prefix icon
 * @param {string} [props.className=''] - Custom container styles
 */
const FilterDropdown = ({
  value = '',
  onChange,
  options = [],
  placeholder = 'Todos',
  label,
  icon: Icon = Filter,
  className = '',
  ...props
}) => {
  return (
    <div className={`flex flex-col space-y-1.5 ${className}`}>
      {label && (
        <label className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider">
          {label}
        </label>
      )}
      <div className="relative w-full">
        {Icon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none">
            <Icon size={14} />
          </div>
        )}
        <select
          value={value}
          onChange={(e) => onChange && onChange(e.target.value)}
          className={`w-full ${Icon ? 'pl-9' : 'px-3'} pr-8 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:border-[#8C6D46] focus:ring-2 focus:ring-[#8C6D46]/20 shadow-sm cursor-pointer transition-all appearance-none`}
          {...props}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none text-[10px]">
          ▼
        </div>
      </div>
    </div>
  );
};

export default FilterDropdown;
