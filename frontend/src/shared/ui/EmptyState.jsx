import React from 'react';
import { Layers } from 'lucide-react';
import Button from './Button';

/**
 * Reusable Empty State Component
 * 
 * @param {Object} props
 * @param {React.ComponentType} [props.icon] - Main icon component
 * @param {string} [props.title='No hay registros'] - Main message
 * @param {string} [props.description='No se encontraron datos para mostrar con los filtros aplicados.'] - Secondary guidance text
 * @param {string} [props.actionLabel] - Label for action button
 * @param {Function} [props.onAction] - Click handler for action button
 * @param {string} [props.className=''] - Custom container classes
 */
const EmptyState = ({
  icon: Icon = Layers,
  title = 'No hay registros',
  description = 'No se encontraron datos para mostrar en este apartado.',
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <div className={`p-12 text-center bg-neutral-50/80 rounded-3xl border border-dashed border-neutral-200 flex flex-col items-center justify-center space-y-3 ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-400">
          <Icon size={24} />
        </div>
      )}
      <div className="max-w-xs space-y-1">
        <h4 className="text-sm font-black text-neutral-700">{title}</h4>
        <p className="text-xs text-neutral-400 font-semibold leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button onClick={onAction} variant="outline" size="sm" className="mt-2">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;
