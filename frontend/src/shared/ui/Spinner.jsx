import React from 'react';

const Spinner = ({
  size = 'md', // 'sm' | 'md' | 'lg'
  color = 'text-primary',
  className = '',
  ...props
}) => {
  const sizes = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-3',
    lg: 'w-12 h-12 border-4',
  };

  return (
    <div className={`flex items-center justify-center ${className}`} {...props}>
      <div
        className={`animate-spin rounded-full border-t-transparent border-neutral-200 ${sizes[size]} ${color}`}
        role="status"
      >
        <span className="sr-only">Cargando...</span>
      </div>
    </div>
  );
};

export default Spinner;
