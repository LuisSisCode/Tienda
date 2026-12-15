import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, ChevronRight, Home, ArrowLeft } from 'lucide-react';

/**
 * SectionHeader Component (Unified Context Card)
 * Embeds breadcrumb navigation, section title, description, primary action, and filters inside ONE card.
 */
const SectionHeader = ({
  title,
  subtitle,
  icon: Icon = Package,
  action,
  breadcrumbs = [],
  onBack,
  backPath,
  children,
  className = ''
}) => {
  const navigate = useNavigate();

  const handleBackClick = () => {
    if (typeof onBack === 'function') {
      onBack();
    } else if (backPath) {
      navigate(backPath);
    } else {
      navigate(-1);
    }
  };

  const showBackButton = Boolean(onBack || backPath);

  return (
    <div className={`bg-white rounded-xl border border-neutral-200/80 shadow-2xs font-sans text-neutral-800 p-3.5 space-y-3 ${className}`}>
      
      {/* Integrated Breadcrumb Bar (Inside Card Top) */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="flex items-center justify-between text-[11px] font-medium text-neutral-400 pb-2 border-b border-neutral-100">
          <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 min-w-0 flex-wrap">
            <Home size={12} className="text-neutral-400 shrink-0 mr-0.5" />
            {breadcrumbs.map((item, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <React.Fragment key={index}>
                  {index > 0 && (
                    <ChevronRight size={11} className="text-neutral-300 shrink-0" />
                  )}
                  {isLast ? (
                    <span className="font-bold text-neutral-700 truncate max-w-[200px] sm:max-w-xs">
                      {item.label}
                    </span>
                  ) : item.path ? (
                    <button
                      onClick={() => navigate(item.path)}
                      className="hover:text-primary transition-colors cursor-pointer truncate max-w-[130px]"
                    >
                      {item.label}
                    </button>
                  ) : (
                    <span className="truncate max-w-[130px]">{item.label}</span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          {showBackButton && (
            <button
              onClick={handleBackClick}
              className="inline-flex items-center space-x-1 text-neutral-400 hover:text-neutral-700 transition-colors text-[11px] font-semibold cursor-pointer shrink-0 ml-2"
            >
              <ArrowLeft size={12} />
              <span>Volver</span>
            </button>
          )}
        </div>
      )}

      {/* Title & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          {Icon && (
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <Icon size={16} />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-neutral-900 tracking-tight leading-tight truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-neutral-400 font-medium leading-normal truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Primary Data Action Button */}
        {action && (
          <div className="shrink-0 self-end sm:self-center">
            {action}
          </div>
        )}
      </div>

      {/* Children: Search bar, Filters Toolbar, Tabs */}
      {children && (
        <div className="pt-1 border-t border-neutral-100/80">
          {children}
        </div>
      )}

    </div>
  );
};

export default SectionHeader;
