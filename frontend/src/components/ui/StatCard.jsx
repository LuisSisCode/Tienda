import React from 'react';

/**
 * Reusable Metric / KPI Card Component
 * 
 * @param {Object} props
 * @param {string} props.title - Card metric title (e.g. "Total Productos")
 * @param {string | number} props.value - Main metric value
 * @param {React.ComponentType} [props.icon] - Icon component
 * @param {string} [props.iconColor='text-[#E31E24] bg-red-50 border-red-100'] - Tailwind style classes for icon box
 * @param {string | React.ReactNode} [props.subtext] - Secondary text / subtitle
 * @param {string | React.ReactNode} [props.badge] - Optional badge or status tag
 * @param {string} [props.className=''] - Custom container styles
 */
const StatCard = ({
  title,
  value,
  icon: Icon,
  iconColor = 'text-[#E31E24] bg-red-50 border-red-100',
  subtext,
  badge,
  className = '',
  ...props
}) => {
  return (
    <div 
      className={`bg-white border border-neutral-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex items-start justify-between select-none ${className}`}
      {...props}
    >
      <div className="space-y-1.5">
        <span className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider block">
          {title}
        </span>
        <div className="flex items-baseline space-x-2">
          <h3 className="text-2xl font-black text-neutral-800 tracking-tight">{value}</h3>
          {badge && <div>{badge}</div>}
        </div>
        {subtext && (
          <p className="text-[11px] font-semibold text-neutral-400">{subtext}</p>
        )}
      </div>

      {Icon && (
        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${iconColor}`}>
          <Icon size={20} />
        </div>
      )}
    </div>
  );
};

export default StatCard;
