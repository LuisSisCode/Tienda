import React from 'react';
import Button from '../../../shared/ui/Button';
import { Plus, Edit2, Trash2 } from 'lucide-react';

const CategoriasTab = ({
  categoriasQuery,
  listCategorias = [],
  setIsCatModalOpen,
  onEditCategoria,
  onDeleteCategoria
}) => {
  return (
    <div className="space-y-3 animate-fade-in font-sans">
      
      <div className="bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider">Plan de Cuentas / Categorías Financieras</h3>
            <p className="text-[10px] text-neutral-400 font-medium mt-0.5">Clasificación contable para el cálculo automático de utilidad de negocio (P&L).</p>
          </div>
          <Button className="bg-neutral-800 hover:bg-neutral-900 text-white font-bold text-xs py-1.5 px-3 rounded-xl flex items-center space-x-1 cursor-pointer" onClick={() => setIsCatModalOpen(true)}>
            <Plus size={14} />
            <span>Nueva Categoría</span>
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-50/80 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Nombre de Categoría</th>
                <th className="py-2.5 px-3">Tipo Movimiento</th>
                <th className="py-2.5 px-3">Clasificación Contable</th>
                <th className="py-2.5 px-3">Descripción</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {categoriasQuery?.isLoading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-400 font-medium">Cargando categorías contables...</td>
                </tr>
              ) : listCategorias.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-400 font-medium">No hay categorías contables registradas.</td>
                </tr>
              ) : (
                listCategorias.map((cat) => {
                  const cTipo = cat.tipo ?? 'egreso';
                  const cClasif = cat.clasificacion ?? 'corriente';

                  return (
                    <tr key={cat.id} className="hover:bg-neutral-50/60 transition-colors font-medium">
                      <td className="py-3 px-3 font-mono text-[11px] font-bold text-neutral-500">#{cat.id}</td>
                      <td className="py-3 px-3 font-bold text-neutral-800">
                        <div className="flex items-center gap-1.5">
                          <span>{cat.nombre}</span>
                          {cat.es_sistema && (
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              Sistema
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cTipo === 'ingreso' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {cTipo.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-neutral-600 capitalize">{String(cClasif).replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-neutral-400 max-w-xs truncate">{cat.descripcion || 'Sin descripción'}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button 
                            title="Editar categoría" 
                            className="p-1.5 hover:bg-neutral-100 rounded-lg text-neutral-600 transition-colors cursor-pointer" 
                            onClick={() => onEditCategoria ? onEditCategoria(cat) : null}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button 
                            title={cat.es_sistema ? "Categoría del sistema protegida" : "Eliminar categoría"} 
                            onClick={() => onDeleteCategoria ? onDeleteCategoria(cat) : null}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              cat.es_sistema 
                                ? 'text-neutral-300 hover:bg-neutral-50 hover:text-neutral-400' 
                                : 'hover:bg-rose-50 text-[#E31E24]'
                            }`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })

              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

export default CategoriasTab;

