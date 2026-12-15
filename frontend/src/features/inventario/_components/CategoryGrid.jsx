import React from 'react';
import { ChevronRight, ArrowLeft, Layers, Shirt } from 'lucide-react';
import Button from '../../../shared/ui/Button';

/**
 * CategoryGrid Component
 * Renders main catalog categories grid or subcategories grid with breadcrumbs.
 * 
 * @param {Object} props
 * @param {Array} props.categories - Main catalog categories list
 * @param {Object | null} props.selectedCategory - Currently selected main category
 * @param {Array} props.subcategories - Subcategories of selected category
 * @param {Function} props.onSelectCategory - Navigation callback for category `(id) => void`
 * @param {Function} props.onSelectSubcategory - Navigation callback for subcategory `(catId, subId) => void`
 * @param {Function} props.onBackToMain - Navigation callback to return to main categories
 * @param {Function} props.formatImgUrl - Helper to normalize image URLs
 * @param {Function} props.getCategoryPlaceholderImage - Helper to return fallback category images
 */
const CategoryGrid = ({
  categories = [],
  selectedCategory = null,
  subcategories = [],
  onSelectCategory,
  onSelectSubcategory,
  onBackToMain,
  formatImgUrl,
  getCategoryPlaceholderImage,
}) => {
  // VIEW 1: Main Categories Grid
  if (!selectedCategory) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div>
          <h2 className="text-xl font-black text-neutral-800 tracking-tight flex items-center space-x-2">
            <Layers className="text-[#E31E24]" size={22} />
            <span>Gestión de Inventario</span>
          </h2>
          <p className="text-xs text-neutral-400 mt-1 font-semibold">
            Seleccione una línea de catálogo para consultar o administrar sus existencias completas.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              onClick={() => onSelectCategory(cat.id)}
              className="group relative h-52 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl hover:scale-[1.015] transition-all duration-300 cursor-pointer border border-neutral-100 bg-neutral-50"
            >
              <img
                src={formatImgUrl(cat.foto) || getCategoryPlaceholderImage(cat.nombre)}
                alt={cat.nombre}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
              
              <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                <h3 className="font-black text-sm tracking-wide uppercase flex items-center justify-between">
                  <span>{cat.nombre}</span>
                  <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </h3>
                <p className="text-[10px] text-neutral-300 line-clamp-2 leading-relaxed font-medium">
                  {cat.descripcion || 'Línea de catálogo registrada en el sistema.'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // VIEW 2: Subcategories Grid under Selected Main Category
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header / Breadcrumbs */}
      <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
        <div className="flex items-center space-x-1.5 text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
          <button 
            onClick={onBackToMain} 
            className="hover:text-[#E31E24] transition-all cursor-pointer"
          >
            Inventario
          </button>
          <ChevronRight size={12} className="text-neutral-300" />
          <span className="text-neutral-800">{selectedCategory.nombre}</span>
        </div>

        <Button 
          onClick={onBackToMain}
          variant="outline"
          size="sm"
          className="flex items-center space-x-1.5 cursor-pointer bg-white"
        >
          <ArrowLeft size={14} />
          <span>Volver</span>
        </Button>
      </div>

      <div>
        <h2 className="text-xl font-black text-neutral-800 tracking-tight">{selectedCategory.nombre}</h2>
        <p className="text-xs text-neutral-500 mt-1 font-semibold leading-relaxed">
          {selectedCategory.descripcion || `Seleccione una subcategoría de ${selectedCategory.nombre} para ver y gestionar productos.`}
        </p>
      </div>

      {subcategories.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
          {subcategories.map((sub) => (
            <div
              key={sub.id}
              onClick={() => onSelectSubcategory(selectedCategory.id, sub.id)}
              className="group relative h-44 rounded-3xl overflow-hidden shadow-sm hover:shadow-lg hover:scale-[1.015] transition-all duration-300 cursor-pointer border border-neutral-100 bg-neutral-50"
            >
              <img
                src={getCategoryPlaceholderImage(sub.nombre || sub.name)}
                alt={sub.nombre || sub.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              
              <div className="absolute bottom-4 left-4 right-4 text-white flex items-center justify-between">
                <h3 className="font-black text-xs tracking-wider uppercase">{sub.nombre || sub.name}</h3>
                <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-12 text-center bg-neutral-50 rounded-3xl border border-dashed border-neutral-200 space-y-2">
          <Shirt className="w-10 h-10 text-neutral-300 mx-auto" />
          <p className="text-xs font-bold text-neutral-600">Sin subcategorías registradas</p>
          <p className="text-[11px] text-neutral-400">No se encontraron subcategorías asociadas a esta línea en la base de datos.</p>
        </div>
      )}
    </div>
  );
};

export default CategoryGrid;
