import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Reusable Button Component
 * 
 * @param {Object} props
 * @param {React.ReactNode} props.children - Button content
 * @param {'button' | 'submit' | 'reset'} [props.type='button'] - HTML button type
 * @param {'primary' | 'secondary' | 'danger' | 'outline' | 'ghost' | 'icon'} [props.variant='primary'] - Visual style variant
 * @param {'sm' | 'md' | 'lg'} [props.size='md'] - Button size
 * @param {boolean} [props.loading=false] - Show loading spinner state
 * @param {boolean} [props.disabled=false] - Disabled state
 * @param {string} [props.className=''] - Custom Tailwind CSS classes
 * @param {Function} [props.onClick] - Click handler
 */
const Button = ({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  onClick,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-bold rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none';
  
  const variants = {
    primary: 'bg-[#8C6D46] hover:bg-[#6E5430] text-white shadow-md shadow-[#8C6D46]/20',
    secondary: 'bg-neutral-900 hover:bg-neutral-800 text-white shadow-md shadow-neutral-900/10',
    danger: 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/10',
    outline: 'border border-neutral-200 hover:bg-neutral-50 text-neutral-700 bg-white shadow-sm',
    ghost: 'hover:bg-neutral-100 text-neutral-700',
    icon: 'p-2 rounded-xl text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 border border-transparent',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-xs',
    lg: 'px-6 py-3 text-sm',
  };

  const sizeStyle = variant === 'icon' ? '' : sizes[size] || sizes.md;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${baseStyles} ${variants[variant] || variants.primary} ${sizeStyle} ${className}`}
      onClick={onClick}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin shrink-0" />}
      {children}
    </button>
  );
};

export default Button;
