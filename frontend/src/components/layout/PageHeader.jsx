import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ArrowLeft, Home, Package } from 'lucide-react';
import Button from '../../shared/ui/Button';

/**
 * Clean & Compact 1-Row Header Component matching screenshot layout:
 * Left: Icon + Section Title (UPPERCASE bold) with Subtitle below or next to it.
 * Right: Breadcrumb (Home icon + Dashboard > Category > Subcategory).
 *
 * Props:
 * - items: Array of breadcrumb items [{ label: 'Dashboard', path: '/dashboard' }, { label: 'Productos', path: '/inventario' }, { label: 'Listado' }]
 * - title: Title to display on left (e.g. "GESTIÓN DE PRODUCTOS" or "VESTIDOS DE NOVIAS")
 * - subtitle: Subtitle below the title (e.g. "Administra y organiza tus productos.")
 * - icon: Lucide icon component for left side (defaults to Package)
 * - actions: Optional buttons aligned on the right next to breadcrumbs or below
 * - onBack: Function or boolean true to render a "Volver" button.
 * - backPath: Optional string path to navigate on back click
 */
const PageHeader = ({
  items = [],
  title,
  subtitle,
  description,
  icon: Icon = Package,
  actions,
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

  const displaySubtitle = subtitle || description;
  const mainTitle = title || (items.length > 0 ? items[items.length - 1].label : '');

  return (
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white py-3.5 px-6 rounded-2xl border border-neutral-200/80 shadow-xs font-sans text-neutral-800 ${className}`}>
      
      {/* LEFT SIDE: Icon + Title + Subtitle */}
      <div className="flex items-center space-x-3 min-w-0">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Icon size={18} />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-base font-extrabold text-neutral-900 tracking-wider uppercase leading-tight truncate">
            {mainTitle}
          </h1>
          {displaySubtitle && (
            <p className="text-[11px] text-neutral-500 font-medium leading-normal truncate">
              {displaySubtitle}
            </p>
          )}
        </div>
      </div>

      {/* RIGHT SIDE: Breadcrumb Navigation + Actions */}
      <div className="flex flex-wrap items-center gap-3 shrink-0 self-end md:self-center">
        {items && items.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 text-xs font-medium text-neutral-500">
            <Home size={14} className="text-primary mr-0.5 shrink-0" />
            {items.map((item, index) => {
              const isLast = index === items.length - 1;
              return (
                <React.Fragment key={index}>
                  {index > 0 && (
                    <ChevronRight size={13} className="text-neutral-300 shrink-0" />
                  )}
                  {isLast ? (
                    <span className="font-bold text-neutral-800">
                      {item.label}
                    </span>
                  ) : item.path ? (
                    <button
                      onClick={() => navigate(item.path)}
                      className="hover:text-primary transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        {(onBack || backPath) && (
          <Button
            onClick={handleBackClick}
            variant="outline"
            size="sm"
            className="flex items-center space-x-1.5 cursor-pointer bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200 text-xs py-1 px-3 rounded-xl font-medium"
          >
            <ArrowLeft size={13} />
            <span>{backLabel}</span>
          </Button>
        )}

        {actions}
      </div>

    </div>
  );
};

export default PageHeader;
