import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Reusable Base Modal / Dialog Component
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether modal is open
 * @param {Function} props.onClose - Close callback handler
 * @param {string | React.ReactNode} [props.title] - Modal header title
 * @param {string | React.ReactNode} [props.subtitle] - Modal header subtitle
 * @param {React.ReactNode} props.children - Modal content body
 * @param {React.ReactNode} [props.footer] - Optional footer action elements
 * @param {'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | '7xl' | 'full'} [props.size='md'] - Modal width size
 * @param {string} [props.maxWidth] - Direct Tailwind max-width class (e.g. 'max-w-3xl')
 * @param {string} [props.className=''] - Custom container classes
 * @param {boolean} [props.closeOnBackdrop=true] - Close when clicking backdrop
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  maxWidth,
  className = '',
  closeOnBackdrop = true,
  ...props
}) => {
  // Disable body scroll and attach ESC listener when modal is open
  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-xl',
    xl: 'max-w-2xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
    '6xl': 'max-w-6xl',
    '7xl': 'max-w-7xl',
    full: 'max-w-[95vw]',
  };

  // Determine actual width class
  let widthClass = sizes[size] || sizes.md;
  if (maxWidth) {
    if (sizes[maxWidth]) {
      widthClass = sizes[maxWidth];
    } else if (maxWidth.startsWith('max-w-')) {
      widthClass = maxWidth;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity" 
        onClick={closeOnBackdrop ? onClose : undefined}
      />

      {/* Modal Container (Adaptive Height) */}
      <div 
        className={`relative bg-white w-full rounded-3xl shadow-2xl border border-neutral-100 flex flex-col max-h-[90vh] overflow-hidden transition-all transform scale-100 select-none z-10 ${widthClass} ${className}`}
        {...props}
      >
        {/* Header */}
        {(title || subtitle) && (
          <div className="p-4 sm:p-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50 shrink-0">
            <div>
              {typeof title === 'string' ? (
                <h3 className="font-black text-sm sm:text-base text-neutral-800 uppercase tracking-wide">{title}</h3>
              ) : (
                title
              )}
              {subtitle && <p className="text-[10px] text-neutral-400 font-bold mt-0.5">{subtitle}</p>}
            </div>
            <button 
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-600 transition-all cursor-pointer"
              title="Cerrar modal"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Content Body (Auto Height Scrollable) */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="p-4 border-t border-neutral-100 flex items-center justify-end space-x-3 bg-neutral-50/50 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
