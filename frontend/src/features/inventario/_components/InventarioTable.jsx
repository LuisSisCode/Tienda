import React from 'react';
import { 
  ChevronRight, 
  ChevronDown, 
  Shirt, 
  AlertTriangle, 
  Eye, 
  Edit3, 
  Trash2, 
  Layers,
  Barcode,
  Printer
} from 'lucide-react';
import StatusBadge from '../../../shared/ui/StatusBadge';
import EmptyState from '../../../shared/ui/EmptyState';
import ImprimirEtiquetasModal from './ImprimirEtiquetasModal';
import { useAuth } from '../../../context/AuthContext';

function ProductoFotoThumbnail({ src, alt = '', className = 'w-full h-full object-contain', iconSize = 16 }) {
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    setError(false);
  }, [src]);

  if (!src || error) {
    return <Shirt size={iconSize} className="text-neutral-400" />;
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setError(true)}
      className={className}
    />
  );
}

/**
 * InventarioTable Component
 * Renders master products list in expandable table format or grid catalog card view.
 */
const InventarioTable = ({
  mappedProducts = [],
  viewMode = 'list',
  expandedRows = {},
  toggleRowExpand,
  handleOpenDetailModal,
  handleOpenEditModal,
  handleDeleteProduct,
  canCreate = false,
  onAddProduct = null,
  canEdit = false,
  canDelete = false,
}) => {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_admin);
  const [modalImprimirProd, setModalImprimirProd] = React.useState(null);

  const handlePrintBarcode = (product, e) => {
    if (e) e.stopPropagation();
    setModalImprimirProd(product);
  };

  if (viewMode === 'list') {
    return (
      <div className="overflow-x-auto border border-neutral-100 rounded-2xl shadow-sm bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-neutral-50/90 border-b border-neutral-200 text-neutral-400 font-extrabold uppercase tracking-wider text-[10px]">
              <th className="py-3.5 px-3 w-8"></th>
              <th className="py-3.5 px-3">Producto</th>
              <th className="py-3.5 px-3">Código de Barras</th>
              <th className="py-3.5 px-3">Marca</th>
              <th className="py-3.5 px-3">Tallas / Colores</th>
              <th className="py-3.5 px-3">Modalidad</th>
              <th className="py-3.5 px-3 text-center">Stock</th>
              {isAdmin && <th className="py-3.5 px-3 text-right">Compra</th>}
              <th className="py-3.5 px-3 text-right">Venta</th>
              <th className="py-3.5 px-3 text-center">Estado</th>
              <th className="py-3.5 px-3 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {Array.isArray(mappedProducts) && mappedProducts.length > 0 ? (
              mappedProducts.map((p) => {
                const isExpanded = Boolean(expandedRows[p.id]);
                const codeValue = p.codigo_barras || '-';
                const marcaNombre = p.marca?.nombre || (typeof p.marca === 'string' ? p.marca : null);

                return (
                  <React.Fragment key={p.id}>
                    {/* Main Product Master Row */}
                    <tr 
                      onClick={() => handleOpenDetailModal(p.id)}
                      className={`hover:bg-neutral-50/80 transition-all font-semibold cursor-pointer group ${isExpanded ? 'bg-neutral-50/50' : ''}`}
                    >
                      {/* Expand Button */}
                      <td className="py-3.5 px-3 text-center" onClick={(e) => toggleRowExpand(p.id, e)}>
                        <button
                          type="button"
                          className="p-1 rounded-lg hover:bg-neutral-200 text-neutral-400 hover:text-neutral-700 transition-all cursor-pointer"
                        >
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      </td>

                      {/* Foto & Producto Name */}
                      <td className="py-3.5 px-3 text-neutral-800 font-bold">
                        <div className="flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-neutral-50 flex items-center justify-center text-neutral-500 shrink-0 overflow-hidden border border-neutral-200/60 shadow-2xs p-0.5">
                            <ProductoFotoThumbnail src={p.foto} alt={p.nombre} />
                          </div>
                          <div>
                            <span className="text-xs font-black text-neutral-800 group-hover:text-[#E31E24] transition-all block">
                              {p.nombre}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Barcode / Código de Barras */}
                      <td className="py-3.5 px-3 font-mono text-neutral-700 font-bold text-[11px]">
                        <div className="flex items-center space-x-1.5 bg-neutral-50 px-2 py-1 rounded-lg border border-neutral-200/60 w-fit">
                          <Barcode size={14} className="text-neutral-500 shrink-0" />
                          <span className="font-mono tracking-tight">{codeValue}</span>
                        </div>
                      </td>

                      {/* Marca */}
                      <td className="py-3.5 px-3">
                        {marcaNombre ? (
                          <span className="inline-block bg-neutral-100 text-neutral-700 text-[9px] font-black px-2.5 py-0.5 rounded-md uppercase">
                            {marcaNombre}
                          </span>
                        ) : (
                          <span className="text-neutral-300 text-[10px] font-normal italic">Sin marca</span>
                        )}
                      </td>

                      {/* Tallas / Colores Visual Summary */}
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col space-y-1">
                          {/* Tallas pills */}
                          {p.tallasDisponibles && p.tallasDisponibles.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {p.tallasDisponibles.slice(0, 4).map((t) => (
                                <span key={t} className="bg-neutral-100 text-neutral-600 text-[9px] font-extrabold px-1.5 py-0.2 rounded">
                                  {t}
                                </span>
                              ))}
                              {p.tallasDisponibles.length > 4 && (
                                <span className="text-[9px] text-neutral-400 font-bold">+{p.tallasDisponibles.length - 4}</span>
                              )}
                            </div>
                          )}
                          
                          {/* Color Hex Swatches */}
                          {p.coloresDisponibles && p.coloresDisponibles.length > 0 && (
                            <div className="flex items-center space-x-1">
                              {p.coloresDisponibles.slice(0, 5).map((c) => (
                                <span
                                  key={c.nombre}
                                  title={c.nombre}
                                  className="w-3 h-3 rounded-full border border-black/20 shadow-sm shrink-0"
                                  style={{ backgroundColor: c.codigo_hex || c.hex }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Modalidad & Permite Alquiler */}
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col space-y-1 items-start">
                          <StatusBadge 
                            status={p.tipo_manejo === 'pieza_unica' || p.tipo === 'P. Única' ? 'pieza_unica' : 'stock'}
                            label={p.tipo || (p.tipo_manejo === 'pieza_unica' ? 'P. Única' : 'Stock')}
                            size="sm"
                          />
                          {p.permite_alquiler && (
                            <span 
                              className="inline-flex items-center text-[9px] font-extrabold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200"
                              title={`Precio Alquiler Base: Bs ${Number(p.precio_alquiler_base || 0).toFixed(2)}`}
                            >
                              Alquila: Bs {Number(p.precio_alquiler_base || 0).toFixed(0)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Stock Total & Stock Bajo Warning */}
                      <td className="py-3.5 px-3 text-center">
                        <div className="flex flex-col items-center">
                          {p.tipo_manejo === 'pieza_unica' ? (
                            (() => {
                              const primeraPieza = p.piezas_unicas?.[0];
                              const estadoPieza = (primeraPieza?.estado || '').toLowerCase();

                              if (estadoPieza === 'alquilada') {
                                return (
                                  <span className="text-[9px] font-extrabold text-sky-800 bg-sky-100 border border-sky-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    Alquilada
                                  </span>
                                );
                              }

                              if (estadoPieza === 'reservada') {
                                return (
                                  <span className="text-[9px] font-extrabold text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    Reservada
                                  </span>
                                );
                              }

                              if (estadoPieza === 'en_mantenimiento' || estadoPieza === 'mantenimiento') {
                                return (
                                  <span className="text-[9px] font-extrabold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    Mantenimiento
                                  </span>
                                );
                              }

                              if (estadoPieza === 'baja') {
                                return (
                                  <span className="text-[9px] font-extrabold text-neutral-800 bg-neutral-200 border border-neutral-300 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    Baja
                                  </span>
                                );
                              }

                              if (estadoPieza === 'vendida' || p.stock_total === 0) {
                                return (
                                  <span className="text-[9px] font-extrabold text-rose-800 bg-rose-100 border border-rose-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    Vendida
                                  </span>
                                );
                              }

                              return (
                                <span className="font-black text-xs text-neutral-700">
                                  {p.stock_total || 1} u.
                                </span>
                              );
                            })()
                          ) : (
                            <>
                              <span className={`font-black text-xs ${p.stock_bajo ? 'text-rose-600 font-black' : 'text-neutral-700'}`}>
                                {p.stock_total} u.
                              </span>
                              {p.stock_total === 0 ? (
                                <span className="text-[8px] font-extrabold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded-full mt-0.5">
                                  Agotado
                                </span>
                              ) : p.stock_bajo ? (
                                <span className="text-[8px] font-extrabold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded-full mt-0.5 flex items-center space-x-0.5">
                                  <AlertTriangle size={8} />
                                  <span>Bajo (mín: {p.stock_minimo})</span>
                                </span>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>

                      {/* Precio Compra (Solo visible para Administradores) */}
                      {isAdmin && (
                        <td className="py-3.5 px-3 text-right text-neutral-400 font-bold">
                          {p.precio_compra > 0 ? `Bs ${Number(p.precio_compra).toFixed(2)}` : '-'}
                        </td>
                      )}

                      {/* Precio Venta */}
                      <td className="py-3.5 px-3 text-right text-neutral-800 font-black">
                        Bs {Number(p.precio_venta).toFixed(2)}
                      </td>

                      {/* Estado */}
                      <td className="py-3.5 px-3 text-center">
                        <StatusBadge status={p.estado} size="sm" />
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={(e) => handlePrintBarcode(p, e)}
                            className="p-1.5 rounded-lg hover:bg-neutral-200 text-neutral-500 hover:text-black transition-all cursor-pointer"
                            title="Imprimir etiquetas 50x25mm"
                          >
                            <Printer size={14} />
                          </button>
                          <button
                            onClick={() => handleOpenDetailModal(p.id)}
                            className="p-1.5 rounded-lg hover:bg-neutral-200 text-neutral-400 hover:text-neutral-700 transition-all cursor-pointer"
                            title="Ver detalle"
                          >
                            <Eye size={14} />
                          </button>
                          {canEdit && (
                            <button
                              onClick={(e) => handleOpenEditModal(p, e)}
                              className="p-1.5 rounded-lg hover:bg-neutral-200 text-neutral-400 hover:text-blue-600 transition-all cursor-pointer"
                              title="Editar producto"
                            >
                              <Edit3 size={14} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={(e) => handleDeleteProduct(p.id, e)}
                              className="p-1.5 rounded-lg hover:bg-neutral-200 text-neutral-400 hover:text-rose-600 transition-all cursor-pointer"
                              title="Eliminar producto"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Expanded Accordion Sub-table & Product Details */}
                    {isExpanded && (
                      <tr className="bg-neutral-50/70 border-b border-neutral-200">
                        <td colSpan="11" className="p-4 pl-12">
                          <div className="bg-white rounded-2xl p-4 border border-neutral-200/80 shadow-inner space-y-4">
                            
                            {/* Header & Barcode Print Actions */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                              <div className="flex items-center space-x-2">
                                <Layers size={15} className="text-[#E31E24]" />
                                <h4 className="text-xs font-black text-neutral-800 uppercase tracking-wider">
                                  Detalle de Producto & Variantes ({(p.variantes || []).length > 0 ? p.variantes.length : (p.piezas_unicas || []).length} ítems)
                                </h4>
                              </div>

                              <div className="flex items-center space-x-2">
                                <div className="flex items-center space-x-1.5 bg-neutral-100 text-neutral-700 font-mono text-[11px] font-bold px-2.5 py-1 rounded-xl border border-neutral-200">
                                  <Barcode size={14} className="text-neutral-500" />
                                  <span>{p.codigo_barras || p.sku}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => handlePrintBarcode(p, e)}
                                  className="inline-flex items-center space-x-1 px-3 py-1 bg-neutral-900 text-white rounded-xl text-[10px] font-bold hover:bg-[#E31E24] transition-all shadow-sm cursor-pointer border border-neutral-800"
                                  title="Imprimir etiqueta 50x25mm"
                                >
                                  <Printer size={12} />
                                  <span>Imprimir Etiqueta</span>
                                </button>
                              </div>
                            </div>
                            {p.descripcion && (
                              <div className="bg-neutral-50 p-3 rounded-xl border border-neutral-100">
                                <h5 className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider mb-1">Descripción Larga</h5>
                                <p className="text-xs text-neutral-700 leading-relaxed font-medium">{p.descripcion}</p>
                              </div>
                            )}

                            {/* Sub-table for Variants */}
                            {p.tipo_manejo === 'stock' && Array.isArray(p.variantes) && p.variantes.length > 0 ? (
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-neutral-100/70 text-neutral-500 font-extrabold uppercase text-[9px]">
                                    <th className="py-2 px-3">Código SKU</th>
                                    <th className="py-2 px-3">Talla</th>
                                    <th className="py-2 px-3">Color</th>
                                    <th className="py-2 px-3 text-center">Stock Físico</th>
                                    {isAdmin && <th className="py-2 px-3 text-right">Precio Compra</th>}
                                    <th className="py-2 px-3 text-right">Precio Venta</th>
                                    <th className="py-2 px-3 text-center">Estado</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                  {p.variantes.filter(v => v.activo !== false && v.activo !== 0).map(v => {
                                    const pCompraVar = v.precio_compra || p.precio_compra;
                                    const pVentaVar = v.precio_venta || p.precio_venta;

                                    return (
                                      <tr key={v.id} className="hover:bg-neutral-50 font-semibold">
                                        <td className="py-2 px-3 font-mono text-neutral-700 font-bold">{v.codigo_barra || v.codigo || '-'}</td>
                                        <td className="py-2 px-3">
                                          <span className="bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded font-extrabold text-[10px]">
                                            {v.talla || 'Única'}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3">
                                          <div className="flex items-center space-x-2">
                                            {v.color_hex && (
                                              <span className="w-3 h-3 rounded-full border border-black/20 shrink-0" style={{ backgroundColor: v.color_hex }} />
                                            )}
                                            <span>{v.color_nombre || v.color?.nombre || 'Único'}</span>
                                          </div>
                                        </td>
                                        <td className="py-2 px-3 text-center font-black text-neutral-800">
                                          {v.stock_actual ?? v.stock ?? 0} u.
                                        </td>
                                        {isAdmin && (
                                          <td className="py-2 px-3 text-right font-bold text-neutral-500 font-mono">
                                            {pCompraVar > 0 ? `Bs ${Number(pCompraVar).toFixed(2)}` : '-'}
                                          </td>
                                        )}
                                        <td className="py-2 px-3 text-right font-black text-neutral-800 font-mono">
                                          Bs {Number(pVentaVar || 0).toFixed(2)}
                                        </td>
                                        <td className="py-2 px-3 text-center">
                                          <span className={`inline-block w-2 h-2 rounded-full ${v.activo ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            ) : p.tipo_manejo === 'pieza_unica' && Array.isArray(p.piezas_unicas) && p.piezas_unicas.length > 0 ? (
                              /* Sub-table for Unique Pieces */
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-neutral-100/70 text-neutral-500 font-extrabold uppercase text-[9px]">
                                    <th className="py-2 px-3">Código SKU</th>
                                    <th className="py-2 px-3">Talla</th>
                                    <th className="py-2 px-3">Color</th>
                                    <th className="py-2 px-3 text-center">Estado Alquiler</th>
                                    {isAdmin && <th className="py-2 px-3 text-right">Precio Compra</th>}
                                    <th className="py-2 px-3 text-right">Precio Venta</th>
                                    <th className="py-2 px-3 text-right">Precio Alquiler</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                  {p.piezas_unicas.map(pu => {
                                    const pCompraPu = pu.precio_compra || p.precio_compra;
                                    const pVentaPu = pu.precio_venta || p.precio_venta;

                                    return (
                                      <tr key={pu.id} className="hover:bg-neutral-50 font-semibold">
                                        <td className="py-2 px-3 font-mono text-neutral-700 font-bold">{pu.codigo_barra || pu.codigo || '-'}</td>
                                        <td className="py-2 px-3">
                                          <span className="bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded font-extrabold text-[10px]">
                                            {pu.talla || 'Única'}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3">
                                          <div className="flex items-center space-x-2">
                                            {pu.color_hex && (
                                              <span className="w-3 h-3 rounded-full border border-black/20 shrink-0" style={{ backgroundColor: pu.color_hex }} />
                                            )}
                                            <span>{pu.color_nombre || pu.color?.nombre || 'Único'}</span>
                                          </div>
                                        </td>
                                        <td className="py-2 px-3 text-center">
                                          <StatusBadge status={pu.estado || 'disponible'} size="sm" />
                                        </td>
                                        {isAdmin && (
                                          <td className="py-2 px-3 text-right font-bold text-neutral-500 font-mono">
                                            {pCompraPu > 0 ? `Bs ${Number(pCompraPu).toFixed(2)}` : '-'}
                                          </td>
                                        )}
                                        <td className="py-2 px-3 text-right font-black text-neutral-800 font-mono">
                                          Bs {Number(pVentaPu || 0).toFixed(2)}
                                        </td>
                                        <td className="py-2 px-3 text-right font-bold text-amber-700 font-mono">
                                          {pu.precio_alquiler ? `Bs ${Number(pu.precio_alquiler).toFixed(2)}` : '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            ) : (
                              <p className="text-[11px] font-semibold text-neutral-400 py-2">
                                No hay variaciones de talla/color asociadas a este producto.
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            ) : (
              <tr>
                <td colSpan="11" className="p-0">
                  <EmptyState 
                    title="No hay productos registrados"
                    description="No se encontraron existencias registradas en esta subcategoría o con los filtros aplicados."
                    actionLabel={canCreate && onAddProduct ? "Registrar Primer Producto" : undefined}
                    onAction={canCreate && onAddProduct ? onAddProduct : undefined}
                    className="border-none rounded-none py-12"
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {modalImprimirProd && (
          <ImprimirEtiquetasModal
            isOpen={Boolean(modalImprimirProd)}
            onClose={() => setModalImprimirProd(null)}
            producto={modalImprimirProd}
            title={`Imprimir Etiquetas — ${modalImprimirProd.nombre || modalImprimirProd.nombre_p || 'Producto'}`}
          />
        )}
      </div>
    );
  }

  /* GRID CATALOG VIEW */
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 pt-2 select-none">
        {Array.isArray(mappedProducts) && mappedProducts.length > 0 ? (
          mappedProducts.map((p) => {
            const marcaNombre = p.marca?.nombre || (typeof p.marca === 'string' ? p.marca : null) || 'Sin marca';
            const codeValue = p.codigo_barras || p.sku;

            return (
              <div 
                key={p.id}
                onClick={() => handleOpenDetailModal(p.id)}
                className="bg-white border border-neutral-100 rounded-3xl overflow-hidden hover:shadow-md transition-shadow cursor-pointer flex flex-col group relative"
              >
                <div className="h-56 w-full bg-neutral-50/70 flex items-center justify-center relative overflow-hidden p-2">
                  <ProductoFotoThumbnail 
                    src={p.foto} 
                    alt={p.nombre} 
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    iconSize={32}
                  />
                  {(() => {
                    if (p.tipo_manejo === 'pieza_unica') {
                      const primeraPieza = p.piezas_unicas?.[0];
                      const estadoPieza = (primeraPieza?.estado || '').toLowerCase();
                      if (estadoPieza === 'alquilada') {
                        return (
                          <div className="absolute top-3 left-3 flex items-center">
                            <span className="text-[9px] font-black uppercase tracking-wider text-white bg-sky-600/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                              Alquilada
                            </span>
                          </div>
                        );
                      }
                      if (estadoPieza === 'reservada') {
                        return (
                          <div className="absolute top-3 left-3 flex items-center">
                            <span className="text-[9px] font-black uppercase tracking-wider text-white bg-purple-600/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                              Reservada
                            </span>
                          </div>
                        );
                      }
                      if (estadoPieza === 'en_mantenimiento' || estadoPieza === 'mantenimiento') {
                        return (
                          <div className="absolute top-3 left-3 flex items-center">
                            <span className="text-[9px] font-black uppercase tracking-wider text-white bg-amber-600/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                              Mantenimiento
                            </span>
                          </div>
                        );
                      }
                      if (estadoPieza === 'baja') {
                        return (
                          <div className="absolute top-3 left-3 flex items-center">
                            <span className="text-[9px] font-black uppercase tracking-wider text-white bg-neutral-700/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                              Baja
                            </span>
                          </div>
                        );
                      }
                      if (estadoPieza === 'vendida' || p.stock_total === 0) {
                        return (
                          <div className="absolute top-3 left-3 flex items-center">
                            <span className="text-[9px] font-black uppercase tracking-wider text-white bg-rose-600/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                              Vendida
                            </span>
                          </div>
                        );
                      }
                    } else if (p.stock_total === 0) {
                      return (
                        <div className="absolute top-3 left-3 flex items-center">
                          <span className="text-[9px] font-black uppercase tracking-wider text-white bg-rose-600/90 backdrop-blur-xs px-2.5 py-1 rounded-xl shadow-sm">
                            Agotado
                          </span>
                        </div>
                      );
                    }
                    return null;
                  })()}
                  <div className="absolute top-3 right-3 flex items-center space-x-1">
                    <button
                      onClick={(e) => handlePrintBarcode(p, e)}
                      className="w-8 h-8 rounded-xl bg-white/90 backdrop-blur-xs hover:bg-[#E31E24] hover:text-white flex items-center justify-center text-neutral-600 shadow-sm transition-all cursor-pointer"
                      title="Imprimir etiquetas físicas para este producto"
                    >
                      <Printer size={14} />
                    </button>
                    {canEdit && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditModal(p);
                        }}
                        className="w-8 h-8 rounded-xl bg-white/90 backdrop-blur-xs hover:bg-neutral-900 hover:text-white flex items-center justify-center text-neutral-600 shadow-sm transition-all cursor-pointer"
                        title="Editar producto"
                      >
                        <Edit3 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider">
                        {marcaNombre}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-neutral-400">{codeValue}</span>
                    </div>
                    <h4 className="font-extrabold text-neutral-800 text-sm line-clamp-1 group-hover:text-[#E31E24] transition-colors">
                      {p.nombre}
                    </h4>
                    <div className="flex items-center space-x-2 text-[11px] text-neutral-500 font-semibold">
                      <span>{p.tipo}</span>
                      {p.variantes && p.variantes.filter(v => v.activo !== false && v.activo !== 0).length > 0 && (
                        <span>• {p.variantes.filter(v => v.activo !== false && v.activo !== 0).length} Variantes</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                    <div>
                      <span className="text-[9px] font-extrabold text-neutral-400 uppercase block">Precio Venta</span>
                      <span className="text-xs font-black text-neutral-800">Bs {Number(p.precio_venta).toFixed(2)}</span>
                    </div>
                    <div className="w-8 h-8 rounded-xl bg-neutral-50 hover:bg-neutral-100 flex items-center justify-center text-neutral-500 group-hover:bg-[#E31E24] group-hover:text-white transition-all">
                      <ChevronRight size={16} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full">
            <EmptyState 
              title="No hay productos registrados"
              description="No se encontraron existencias registradas en esta subcategoría o con los filtros aplicados."
              actionLabel={canCreate && onAddProduct ? "Registrar Primer Producto" : undefined}
              onAction={canCreate && onAddProduct ? onAddProduct : undefined}
            />
          </div>
        )}
      </div>

      {modalImprimirProd && (
        <ImprimirEtiquetasModal
          isOpen={Boolean(modalImprimirProd)}
          onClose={() => setModalImprimirProd(null)}
          producto={modalImprimirProd}
          title={`Imprimir Etiquetas — ${modalImprimirProd.nombre || modalImprimirProd.nombre_p || 'Producto'}`}
        />
      )}
    </>
  );
};

export default InventarioTable;
