import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';

/**
 * BrandCombobox Component
 * Searchable brand selector with inline brand creation capability.
 */
const BrandCombobox = ({ 
  value, 
  selectedBrandId,
  onChange, 
  onSelectBrand,
  brands = [], 
  onAddBrand,
  onOpenCreateModal 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef(null);

  const currentValue = selectedBrandId !== undefined ? selectedBrandId : value;
  const handleBrandChange = onSelectBrand || onChange || (() => {});
  const handleCreate = onOpenCreateModal || onAddBrand || (() => {});

  const getBrandId = (b) => b.id_marca ?? b.id ?? b.id_brand;

  const selectedBrand = brands.find(b => String(getBrandId(b)) === String(currentValue));

  const normalize = (str) => {
    if (!str) return '';
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };

  const filteredBrands = brands.filter(b => 
    normalize(b.nombre || b.nombre_marca || '').includes(normalize(searchTerm))
  );

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (brandId) => {
    handleBrandChange(brandId);
    setIsOpen(false);
    setSearchTerm('');
  };

  const handleOpenAddModal = (initialName = '') => {
    setIsOpen(false);
    handleCreate(initialName || searchTerm, (newId) => handleBrandChange(newId));
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center space-x-1.5">
        <div className="relative flex-1">
          <input
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-label="Seleccionar o buscar marca"
            value={isOpen ? searchTerm : (selectedBrand ? (selectedBrand.nombre || selectedBrand.nombre_marca) : '')}
            onFocus={() => {
              setIsOpen(true);
              setSearchTerm('');
            }}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            placeholder={selectedBrand ? (selectedBrand.nombre || selectedBrand.nombre_marca) : "Buscar o seleccionar marca..."}
            className="w-full pl-3 pr-8 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold text-neutral-800 transition-all placeholder-neutral-400"
          />
          {currentValue ? (
            <button
              type="button"
              onClick={() => {
                handleBrandChange('');
                setSearchTerm('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 text-xs font-bold p-0.5"
              title="Quitar marca"
            >
              <X size={12} />
            </button>
          ) : (
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          )}
        </div>

        {/* Plus Button next to Marca selector */}
        <button
          type="button"
          onClick={() => handleOpenAddModal(searchTerm)}
          aria-label="Agregar nueva marca"
          title="Agregar nueva marca"
          className="w-9 h-9 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 font-bold rounded-xl flex items-center justify-center border border-neutral-200 transition-all shrink-0 cursor-pointer"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-2xl shadow-xl z-50 max-h-48 overflow-y-auto animate-fade-in p-1 text-xs select-none">
          <div
            onClick={() => handleSelect('')}
            className={`px-3 py-2 rounded-xl cursor-pointer font-bold transition-all ${
              !currentValue ? 'bg-neutral-100 text-neutral-800' : 'hover:bg-neutral-50 text-neutral-500'
            }`}
          >
            Sin marca (Desmarcar)
          </div>

          {filteredBrands.length > 0 ? (
            filteredBrands.map(b => {
              const bId = getBrandId(b);
              const bNombre = b.nombre || b.nombre_marca;
              const isSelected = String(currentValue) === String(bId);
              return (
                <div
                  key={bId}
                  onClick={() => handleSelect(bId)}
                  className={`px-3 py-2 rounded-xl cursor-pointer font-bold flex items-center justify-between transition-all ${
                    isSelected 
                      ? 'bg-red-50 text-[#E31E24] font-black' 
                      : 'hover:bg-neutral-50 text-neutral-700'
                  }`}
                >
                  <span>{bNombre}</span>
                  {b.codigo && <span className="text-[9px] font-mono text-neutral-400">{b.codigo}</span>}
                </div>
              );
            })
          ) : (
            <div className="p-3 text-center text-neutral-400 space-y-2">
              <p className="text-[11px] font-semibold">No se encontraron marcas</p>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal(searchTerm)}
                  className="w-full py-1.5 px-3 bg-red-50 hover:bg-red-100 text-[#E31E24] rounded-xl text-[10px] font-black border border-red-100 transition-all flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Plus size={12} />
                  <span>+ Crear "{searchTerm}"</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BrandCombobox;
