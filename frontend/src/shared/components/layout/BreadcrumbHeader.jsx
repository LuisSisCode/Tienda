import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ArrowLeft, Home } from 'lucide-react';

/**
 * Slim Breadcrumb Sub-bar integrated directly under Topbar header.
 * No card borders/shadows/margin — rendered as a clean sub-strip fused with top navigation.
 */
const BreadcrumbHeader = ({
  items = [],
  onBack,
  backPath,
  backLabel = 'Volver',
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

  if (!items || items.length === 0) return null;

  return (
    <div className={`w-full bg-white rounded-xl border border-neutral-200/80 shadow-2xs py-2 px-3.5 flex items-center justify-between text-xs font-sans select-none shrink-0 ${className}`}>
      {/* Breadcrumb Items */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 min-w-0 flex-wrap text-neutral-500 font-medium">
        <Home size={13} className="text-neutral-400 shrink-0 mr-0.5" />
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <React.Fragment key={index}>
              {index > 0 && (
                <ChevronRight size={12} className="text-neutral-300 shrink-0" />
              )}
              {isLast ? (
                <span className="font-bold text-neutral-800 truncate max-w-[220px] sm:max-w-xs">
                  {item.label}
                </span>
              ) : item.path ? (
                <button
                  onClick={() => navigate(item.path)}
                  className="hover:text-primary transition-colors cursor-pointer truncate max-w-[150px]"
                >
                  {item.label}
                </button>
              ) : (
                <span className="truncate max-w-[150px]">{item.label}</span>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {/* Volver Button (Aligned Right) */}
      {showBackButton && (
        <button
          onClick={handleBackClick}
          className="flex items-center space-x-1 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft size={12} />
          <span>{backLabel}</span>
        </button>
      )}
    </div>
  );
};

export default BreadcrumbHeader;
