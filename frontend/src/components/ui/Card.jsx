import React from 'react';

const Card = ({
  title,
  subtitle,
  icon: Icon,
  iconColor = 'text-primary bg-primary/10 border-primary/20',
  extra,
  children,
  className = '',
  ...props
}) => {
  return (
    <div className={`bg-white border border-neutral-200/80 rounded-xl shadow-2xs overflow-hidden ${className}`} {...props}>
      {(title || subtitle || Icon || extra) && (
        <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/30">
          <div className="flex items-center space-x-3">
            {Icon && (
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${iconColor} shrink-0`}>
                <Icon size={16} />
              </div>
            )}
            <div>
              {title && <h3 className="font-bold text-neutral-800 text-sm leading-tight">{title}</h3>}
              {subtitle && <p className="text-xs text-neutral-400 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {extra && <div className="flex items-center space-x-2">{extra}</div>}
        </div>
      )}
      <div className="p-4">
        {children}
      </div>
    </div>
  );
};

export default Card;
