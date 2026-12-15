import React from 'react';

const Input = ({
  label,
  type = 'text',
  error,
  helperText,
  icon: Icon,
  className = '',
  id,
  ...props
}) => {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none">
            <Icon size={16} />
          </div>
        )}
        <input
          type={type}
          id={id}
          className={`w-full ${Icon ? 'pl-10' : 'px-4'} py-2.5 rounded-xl bg-white border ${
            error ? 'border-red-500 focus:border-red-500' : 'border-neutral-200 focus:border-primary'
          } text-xs text-neutral-800 placeholder-neutral-450 focus:outline-none transition-all ${className}`}
          {...props}
        />
      </div>
      {error && (
        <p className="text-[10px] text-red-500 mt-1 font-semibold">{error}</p>
      )}
      {!error && helperText && (
        <p className="text-[10px] text-neutral-400 mt-1">{helperText}</p>
      )}
    </div>
  );
};

export default Input;
