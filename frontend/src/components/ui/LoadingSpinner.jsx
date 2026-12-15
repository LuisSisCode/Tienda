import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Reusable Loading Spinner & Overlay Component
 * 
 * @param {Object} props
 * @param {boolean} [props.fullScreen=false] - Show full screen backdrop overlay
 * @param {string} [props.label='Cargando información...'] - Text message next to spinner
 * @param {string} [props.color='text-[#8C6D46]'] - Icon color
 * @param {string} [props.className=''] - Custom styles
 */
const LoadingSpinner = ({
  fullScreen = false,
  label = 'Cargando información...',
  color = 'text-[#8C6D46]',
  className = '',
}) => {
  if (fullScreen) {
    return (
      <div className="absolute inset-0 bg-white/75 backdrop-blur-[2px] flex items-center justify-center z-50 transition-all duration-300">
        <div className="flex flex-col items-center space-y-3 bg-white p-6 rounded-3xl shadow-xl border border-neutral-100">
          <Loader2 className={`w-9 h-9 ${color} animate-spin`} />
          {label && <span className="text-xs font-bold text-neutral-600">{label}</span>}
        </div>
      </div>
    );
  }

  return (
    <div className={`py-12 flex flex-col items-center justify-center space-y-3 ${className}`}>
      <Loader2 className={`w-8 h-8 ${color} animate-spin`} />
      {label && <p className="text-xs font-bold text-neutral-500">{label}</p>}
    </div>
  );
};

export default LoadingSpinner;
