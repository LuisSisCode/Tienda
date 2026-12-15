import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { X } from 'lucide-react';

/**
 * Reusable Base Modal / Dialog Component
 *
 * Rendered via createPortal into document.body so it is never clipped by
 * ancestor overflow or transform/filter stacking contexts.
 *
 * @param {Object}            props
 * @param {boolean}           props.isOpen            - Whether modal is open
 * @param {Function}          props.onClose           - Close callback handler
 * @param {React.ReactNode}   [props.header]          - Full-bleed header rendered before the body, without body padding
 * @param {string|ReactNode}  [props.title]           - Header title (used only when `header` prop is absent)
 * @param {string|ReactNode}  [props.subtitle]        - Header subtitle (used only when `header` prop is absent)
 * @param {React.ReactNode}   props.children          - Modal content body
 * @param {React.ReactNode}   [props.footer]          - Optional footer action elements
 * @param {string}            [props.bodyClassName]   - Extra classes applied to the body scroll container
 * @param {boolean}           [props.padded=true]     - When false the body renders without any padding
 * @param {'sm'|'md'|'lg'|'xl'|'2xl'|'3xl'|'4xl'|'5xl'|'6xl'|'7xl'|'full'} [props.size='md'] - Modal width size
 * @param {string}            [props.maxWidth]        - Direct Tailwind max-width class override (e.g. 'max-w-3xl')
 * @param {string}            [props.className]       - Extra classes on the panel container
 * @param {boolean}           [props.closeOnBackdrop=true] - Close when clicking the backdrop
 * @param {boolean}           [props.closeOnEscape=true]   - Close when pressing Escape
 */
const Modal = ({
  isOpen,
  onClose,
  header,
  title,
  subtitle,
  children,
  footer,
  bodyClassName = '',
  padded = true,
  size = 'md',
  maxWidth,
  className = '',
  closeOnBackdrop = true,
  closeOnEscape = true,
  lockScroll = true,
  overlayClassName = '',
  ...props
}) => {
  const panelRef = useRef(null);

  // Shared, counter-based scroll lock — safe when multiple overlays are stacked
  useBodyScrollLock(isOpen && lockScroll);

  // Initial focus effect
  useEffect(() => {
    if (!isOpen) return;

    const raf = requestAnimationFrame(() => {
      if (!panelRef.current) return;
      const focusable = panelRef.current.querySelector(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) {
        focusable.focus();
      } else {
        panelRef.current.focus();
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  // ESC listener
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && closeOnEscape) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, closeOnEscape]);

  if (!isOpen) return null;

  const sizes = {
    sm:   'max-w-md',
    md:   'max-w-lg',
    lg:   'max-w-xl',
    xl:   'max-w-2xl',
    '2xl':'max-w-2xl',
    '3xl':'max-w-3xl',
    '4xl':'max-w-4xl',
    '5xl':'max-w-5xl',
    '6xl':'max-w-6xl',
    '7xl':'max-w-7xl',
    full: 'max-w-[95vw]',
  };

  let widthClass = sizes[size] || sizes.md;
  if (maxWidth) {
    widthClass = sizes[maxWidth] ?? (maxWidth.startsWith('max-w-') ? maxWidth : widthClass);
  }

  // Close only when the mousedown lands directly on the backdrop, not on a child
  const handleBackdropMouseDown = (e) => {
    if (closeOnBackdrop && e.target === e.currentTarget) {
      onClose();
    }
  };

  // Body padding class — omitted when padded=false or a custom bodyClassName supplies its own
  const bodyPadding = padded ? 'p-5 sm:p-6' : '';

  const modal = (
    /* Overlay — no animate-fade-in here; transform on the overlay creates a containing block */
    <div
      className={`fixed inset-0 z-[9998] overflow-y-auto overscroll-contain p-4 sm:p-6 bg-black/60 backdrop-blur-[2px] ${overlayClassName}`}
      onMouseDown={handleBackdropMouseDown}
    >
      {/* Centering wrapper */}
      <div className="flex min-h-full items-center justify-center">
        {/* Panel — animate-fade-in lives here, never on the overlay */}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className={`animate-fade-in my-auto relative bg-white w-full rounded-3xl shadow-2xl border border-neutral-100 flex flex-col max-h-[calc(100vh-2rem)] overflow-hidden select-none outline-none ${widthClass} ${className}`}
          {...props}
        >
          {/* ── Full-bleed custom header (via prop) ─────────────────────────── */}
          {header && (
            <div className="shrink-0">
              {header}
            </div>
          )}

          {/* ── Built-in title/subtitle header (when no custom header prop) ──── */}
          {!header && (title || subtitle) && (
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

          {/* ── Body ──────────────────────────────────────────────────────────── */}
          <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyPadding} ${bodyClassName}`}>
            {children}
          </div>

          {/* ── Footer ────────────────────────────────────────────────────────── */}
          {footer && (
            <div className="p-4 border-t border-neutral-100 flex items-center justify-end space-x-3 bg-neutral-50/50 shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};

export default Modal;


