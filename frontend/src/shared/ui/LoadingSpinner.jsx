import React from 'react';
import { createPortal } from 'react-dom';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { Loader2 } from 'lucide-react';

/**
 * Reusable Loading Spinner & Overlay Component
 * 
 * @param {Object} props
 * @param {boolean} [props.fullScreen=false] - Show full-screen backdrop overlay via portal
 * @param {string} [props.label='Cargando información...'] - Text message next to spinner
 * @param {string} [props.color='text-[#8C6D46]'] - Icon color
 * @param {string} [props.className=''] - Custom styles (inline variant only)
 */
const LoadingSpinner = ({
  fullScreen = false,
  label = 'Cargando información...',
  color = 'text-[#8C6D46]',
  className = '',
}) => {
  // SSR guard: no document in server-side environments
  if (typeof document === 'undefined') return null;

  if (fullScreen) {
    return <FullScreenOverlay label={label} color={color} />;
  }

  return (
    <div className={`py-12 flex flex-col items-center justify-center space-y-3 ${className}`}>
      <Loader2 className={`w-8 h-8 ${color} animate-spin motion-reduce:animate-none`} />
      {label && <p className="text-xs font-bold text-neutral-500">{label}</p>}
    </div>
  );
};

/**
 * Full-screen overlay rendered via createPortal directly into document.body,
 * so it is never clipped by ancestor overflow or transform contexts.
 */
const FullScreenOverlay = ({ label, color }) => {
  useBodyScrollLock(true);

  const overlay = (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-white/75 backdrop-blur-[2px] transition-all duration-300"
    >
      <div className="flex flex-col items-center space-y-3 bg-white p-6 rounded-3xl shadow-xl border border-neutral-100">
        <Loader2
          className={`w-9 h-9 ${color} animate-spin motion-reduce:animate-none`}
        />
        {label && (
          <span className="text-xs font-bold text-neutral-600">{label}</span>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
};

export default LoadingSpinner;
