import React from 'react';
import { AlertTriangle, List, LayoutGrid } from 'lucide-react';
import BarcodeScannerInput from './BarcodeScannerInput';

/**
 * InventarioFilters Component
 * Toolbar controls for search, scanner barcode search, brand filtering, low stock filter, and layout view mode switcher.
 * 
 * @param {Object} props
 * @param {string} props.buscar - Search term
 * @param {Function} props.setBuscar - Search term setter
 * @param {Function} props.handleBarcodeScan - Exact scanner barcode handler
 * @param {string | number} props.selectedBrand - Selected brand ID
 * @param {Function} props.setSelectedBrand - Selected brand setter
 * @param {Array<{ id: string | number, nombre: string }>} props.brands - List of available brands
 * @param {boolean} props.stockBajoOnly - Low stock filter toggle boolean
 * @param {Function} props.setStockBajoOnly - Low stock toggle setter
 * @param {'list' | 'grid'} props.viewMode - Current layout view mode ('list' | 'grid')
 * @param {Function} props.setViewMode - View mode setter
 * @param {string} [props.subCategoryName] - Name of active subcategory for placeholder
 * @param {number} [props.perPage] - Current items per page
 * @param {Function} [props.onPerPageChange] - Handler for changing items per page
 */
const InventarioFilters = ({
  buscar,
  setBuscar,
  isSearching = false,
  handleBarcodeScan,
  selectedBrand,
  setSelectedBrand,
  brands = [],
  stockBajoOnly,
  setStockBajoOnly,
  viewMode,
  setViewMode,
  subCategoryName = 'esta categoría',
  perPage,
  onPerPageChange,
}) => {
  const brandList = Array.isArray(brands)
    ? brands
    : (brands && typeof brands === 'object' ? Object.values(brands) : []);

  return (
    <div className="bg-neutral-50/80 p-3.5 rounded-2xl border border-neutral-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex flex-col sm:flex-row items-center gap-3 flex-1">
        
        {/* Dedicated Barcode Scanner & Search Input */}
        <div className="flex-1 w-full">
          <BarcodeScannerInput
            onManualSearch={setBuscar}
            onBarcodeScan={handleBarcodeScan}
            autoFocus={true}
            isSearching={isSearching}
            value={buscar}
            placeholder={`Escanear código de barras o buscar producto en ${subCategoryName}...`}
          />
        </div>

        {/* Brand Selector Dropdown */}
        <div className="w-full sm:w-48">
          <select
            value={selectedBrand || ''}
            onChange={(e) => setSelectedBrand && setSelectedBrand(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:border-[#E31E24] shadow-sm cursor-pointer"
          >
            <option value="">Todas las marcas</option>
            {brandList.map(b => (
              <option key={b.id || b.id_marca} value={b.id || b.id_marca}>{b.nombre}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0 justify-between md:justify-end">
        
        {/* Selector Por Página */}
        {perPage && onPerPageChange && (
          <div className="w-24">
            <select
              value={perPage}
              onChange={(e) => onPerPageChange(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 bg-white border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:border-[#E31E24] shadow-sm cursor-pointer"
              title="Cantidad de productos por página"
            >
              <option value={10}>10 / pág</option>
              <option value={15}>15 / pág</option>
              <option value={25}>25 / pág</option>
              <option value={50}>50 / pág</option>
            </select>
          </div>
        )}

        {/* Low Stock Warning Filter Button */}
        <button
          type="button"
          onClick={() => setStockBajoOnly(!stockBajoOnly)}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 border ${
            stockBajoOnly 
              ? 'bg-rose-50 text-rose-700 border-rose-200 shadow-sm' 
              : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
          }`}
        >
          <AlertTriangle size={14} className={stockBajoOnly ? 'text-rose-600' : 'text-neutral-400'} />
          <span>Stock Bajo</span>
        </button>
        
        {/* View Mode Switcher */}
        <div className="flex items-center space-x-1 bg-neutral-200/60 p-1 rounded-xl">
          <button 
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${viewMode === 'list' ? 'bg-white text-neutral-800 shadow-sm' : 'text-neutral-400 hover:text-neutral-600'}`}
            title="Vista de Tabla (Detalle completo)"
          >
            <List size={15} />
          </button>
          <button 
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${viewMode === 'grid' ? 'bg-white text-neutral-800 shadow-sm' : 'text-neutral-400 hover:text-neutral-600'}`}
            title="Vista de Cuadrícula (Catálogo)"
          >
            <LayoutGrid size={15} />
          </button>
        </div>

      </div>
    </div>
  );
};

export default InventarioFilters;
