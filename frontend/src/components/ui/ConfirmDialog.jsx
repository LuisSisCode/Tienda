import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

/**
 * Reusable Confirmation Dialog Component
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Is dialog visible
 * @param {Function} props.onClose - Close/Cancel handler
 * @param {Function} props.onConfirm - Confirm action handler
 * @param {string} [props.title='¿Está seguro de realizar esta acción?'] - Title
 * @param {string} [props.message='Esta acción no se podrá deshacer.'] - Detailed description
 * @param {string} [props.confirmText='Confirmar'] - Label for confirm button
 * @param {string} [props.cancelText='Cancelar'] - Label for cancel button
 * @param {'danger' | 'warning' | 'primary'} [props.variant='danger'] - Visual style of confirm button
 * @param {boolean} [props.loading=false] - Loading state during async execution
 */
const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = '¿Está seguro de realizar esta acción?',
  message = 'Esta acción no se podrá deshacer.',
  confirmText = 'Eliminar',
  cancelText = 'Cancelar',
  variant = 'danger',
  loading = false,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      closeOnBackdrop={!loading}
    >
      <div className="flex flex-col items-center text-center space-y-4 py-2">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
          variant === 'danger' ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-amber-50 text-amber-600 border border-amber-100'
        }`}>
          <AlertTriangle size={24} />
        </div>

        <div className="space-y-1">
          <h3 className="text-base font-black text-neutral-800">{title}</h3>
          <p className="text-xs text-neutral-500 font-semibold leading-relaxed max-w-xs">{message}</p>
        </div>

        <div className="flex items-center justify-center space-x-3 pt-4 w-full border-t border-neutral-100">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="flex-1"
          >
            {cancelText}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            className="flex-1"
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;
