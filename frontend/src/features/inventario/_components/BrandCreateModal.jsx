import React from 'react';
import { Plus, AlertCircle } from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import Button from '../../../shared/ui/Button';

/**
 * BrandCreateModal Component
 * Modal for creating a new brand on the fly.
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether modal is visible
 * @param {Function} props.onClose - Close callback
 * @param {Object} props.brandForm - Controlled form state `{ nombre, codigo, descripcion }`
 * @param {Function} props.setBrandForm - Form state setter
 * @param {Function} props.onSave - Save submit handler
 * @param {boolean} [props.savingBrand=false] - Loading state
 * @param {string | null} [props.brandError=null] - Error message
 */
const BrandCreateModal = ({
  isOpen,
  onClose,
  brandForm,
  setBrandForm,
  onSave,
  savingBrand = false,
  brandError = null,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center text-[#E31E24]">
            <Plus size={18} />
          </div>
          <div>
            <h3 className="font-black text-sm text-neutral-800 uppercase tracking-wide">
              Nueva Marca
            </h3>
            <p className="text-[10px] text-neutral-400 font-bold">Registrar nueva marca en el catálogo</p>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {brandError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-2xl text-xs font-bold flex items-start space-x-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{brandError}</span>
          </div>
        )}

        <form onSubmit={onSave} className="space-y-4 text-xs font-semibold text-neutral-700">
          <div className="flex flex-col space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Nombre de la Marca *</label>
            <input
              type="text"
              value={brandForm.nombre}
              onChange={(e) => setBrandForm(prev => ({ ...prev, nombre: e.target.value }))}
              required
              className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
              placeholder="ej. Pronovias, Rosa Clará, Dior"
            />
          </div>

          <div className="flex flex-col space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Descripción (Opcional)</label>
            <textarea
              rows={2}
              value={brandForm.descripcion}
              onChange={(e) => setBrandForm(prev => ({ ...prev, descripcion: e.target.value }))}
              className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold resize-none"
              placeholder="Línea de alta costura o proveedor..."
            />
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-neutral-100">
            <Button 
              type="button"
              onClick={onClose}
              variant="outline"
              size="sm"
            >
              Cancelar
            </Button>
            <Button 
              type="submit"
              loading={savingBrand}
              variant="primary"
              size="sm"
            >
              Guardar Marca
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default BrandCreateModal;
