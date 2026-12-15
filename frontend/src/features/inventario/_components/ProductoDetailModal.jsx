import React from 'react';
import { UserCheck, AlertCircle, Barcode, Printer, X } from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import LoadingSpinner from '../../../shared/ui/LoadingSpinner';
import StatusBadge from '../../../shared/ui/StatusBadge';
import BarcodePreview from './BarcodePreview';
import api from '../../../services/http/api';
import BarcodeLabelTemplate from '../../../shared/components/ui/BarcodeLabelTemplate';
import ImprimirEtiquetasModal from './ImprimirEtiquetasModal';
import { printBarcodeLabel } from '../../../shared/utils/printThermal';
import { printLabelsDirect } from '../../../shared/utils/directThermalPrinter';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';

/**
 * ProductoDetailModal Component
 * Modal for displaying complete product details, photo gallery, prices, variants/pieces list, and audit data.
 */
const ProductoDetailModal = ({
  isOpen,
  onClose,
  loadingDetail = false,
  selectedProduct = null,
  selectedCategory = null,
  activePhotoUrl = null,
  setActivePhotoUrl,
  formatImgUrl,
  getCategoryPlaceholderImage,
  onProductUpdated = null,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = Boolean(user?.is_admin);
  const perms = user?.permissions?.Inventario || {};
  const canEdit = isAdmin || (user?.hasPermission ? user.hasPermission('Inventario', 'puede_editar') : Boolean(perms.puede_editar));
  const [printTarget, setPrintTarget] = React.useState(null);
  const [showBatchModal, setShowBatchModal] = React.useState(false);
  const [piezasState, setPiezasState] = React.useState([]);
  const [updatingPiezaId, setUpdatingPiezaId] = React.useState(null);

  React.useEffect(() => {
    if (selectedProduct?.piezas_unicas) {
      setPiezasState(selectedProduct.piezas_unicas);
    } else {
      setPiezasState([]);
    }
  }, [selectedProduct]);

  const handleCambiarEstadoPieza = async (piezaId, nuevoEstado) => {
    if (!piezaId || !nuevoEstado) return;
    if (!canEdit) {
      showToast("No tienes permiso para modificar el estado de las prendas.", "error");
      return;
    }
    setUpdatingPiezaId(piezaId);
    try {
      await api.inventario.piezasUnicas.actualizar(piezaId, { estado: nuevoEstado });
      setPiezasState(prev => prev.map(p => {
        const idActual = p.id || p.id_pieza;
        if (idActual === piezaId) {
          return { ...p, estado: nuevoEstado };
        }
        return p;
      }));
      showToast("Estado de la prenda actualizado con éxito.", "success");
      if (typeof onProductUpdated === 'function') {
        onProductUpdated();
      }
    } catch (err) {
      console.error("Error al actualizar estado de pieza única:", err);
      const errMsg = err?.response?.data?.message || "Error al actualizar el estado de la prenda.";
      showToast(errMsg, "error");
    } finally {
      setUpdatingPiezaId(null);
    }
  };

  const handlePrintBarcode = (target = null) => {
    if (!selectedProduct) return;
    setPrintTarget(target);
    setShowBatchModal(true);
  };

  const barcodeValue = selectedProduct?.codigo_barras || (selectedProduct?.id ? `P${String(selectedProduct.id).padStart(12, '0')}` : 'P000000000001');

  const defaultPhoto = selectedProduct?.fotos?.find(f => f.es_principal)?.url || selectedProduct?.fotos?.[0]?.url || selectedProduct?.foto_principal || selectedProduct?.foto || null;
  const currentPhoto = activePhotoUrl || defaultPhoto;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="5xl"
    >
      {loadingDetail ? (
        <LoadingSpinner label="Cargando detalles completos del producto..." className="py-20" />
      ) : selectedProduct ? (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between border-b border-neutral-100 pb-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <StatusBadge 
                  status={selectedProduct.tipo_manejo === 'stock' ? 'stock' : 'pieza_unica'}
                  label={selectedProduct.tipo_manejo === 'stock' ? 'Stock General' : 'P. Única'}
                  size="sm"
                />
                {(selectedProduct.marca?.nombre || (typeof selectedProduct.marca === 'string' && selectedProduct.marca)) && (
                  <span className="text-[9px] font-black tracking-wider bg-red-50 text-[#E31E24] px-2.5 py-0.5 rounded-full uppercase border border-red-100">
                    {selectedProduct.marca?.nombre || selectedProduct.marca}
                  </span>
                )}
                <StatusBadge 
                  status={selectedProduct.activo ? 'activo' : 'inactivo'}
                  size="sm"
                />
              </div>
              <h2 className="text-xl font-black text-neutral-800 tracking-tight mt-1">{selectedProduct.nombre || selectedProduct.nombre_p}</h2>
              <p className="text-[10px] text-neutral-400 font-bold tracking-wide uppercase">
                Categoría: {selectedProduct.categoria?.nombre || (typeof selectedProduct.categoria === 'string' ? selectedProduct.categoria : null) || selectedCategory?.nombre || 'General'}
              </p>
            </div>

            {/* Botones: Imprimir + Cerrar */}
            <div className="flex items-center space-x-2 shrink-0">
              <button
                onClick={() => { setPrintTarget(null); setShowBatchModal(true); }}
                className="inline-flex items-center space-x-1.5 px-3 py-2 bg-neutral-900 text-white rounded-xl text-xs font-bold hover:bg-[#E31E24] transition-all shadow-sm cursor-pointer"
                title="Imprimir etiquetas de código de barras para todas las variantes o piezas de este producto"
              >
                <Printer size={14} />
                <span>Imprimir Etiquetas</span>
              </button>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-600 transition-all cursor-pointer"
                title="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-xs font-semibold text-neutral-700">
            
            {/* Left Column: Photos Viewer */}
            <div className="md:col-span-4 space-y-4">
              <div className="aspect-[4/5] rounded-3xl overflow-hidden bg-neutral-50/80 border border-neutral-200/80 shadow-sm relative p-2 flex items-center justify-center">
                <img 
                  src={formatImgUrl(currentPhoto) || getCategoryPlaceholderImage(selectedProduct.nombre)} 
                  alt={selectedProduct.nombre} 
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    const fallback = getCategoryPlaceholderImage(selectedProduct.nombre);
                    if (e.target.src !== fallback) e.target.src = fallback;
                  }}
                />
              </div>
              
              {/* Thumbnail Selector */}
              {Array.isArray(selectedProduct.fotos) && selectedProduct.fotos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {selectedProduct.fotos.map(f => (
                    <button
                      key={f.id_foto || f.id}
                      onClick={() => setActivePhotoUrl(f.url)}
                      className={`aspect-square rounded-xl overflow-hidden border-2 bg-neutral-50/80 transition-all cursor-pointer p-1 ${
                        (currentPhoto === f.url || activePhotoUrl === f.url) ? 'border-[#E31E24] shadow-sm' : 'border-neutral-200 hover:border-neutral-300'
                      }`}
                    >
                      <img 
                        src={formatImgUrl(f.url)} 
                        alt="" 
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          const fallback = getCategoryPlaceholderImage(selectedProduct.nombre);
                          if (e.target.src !== fallback) e.target.src = fallback;
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Barcode Render Preview */}
              <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-100 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
                  <span className="flex items-center space-x-1">
                    <Barcode size={14} className="text-[#E31E24]" />
                    <span>Código de Barras Registrado</span>
                  </span>
                </div>
                <BarcodePreview value={barcodeValue} height={40} width={1.5} />
              </div>
            </div>

            {/* Right Column: Information & Costs */}
            <div className="md:col-span-8 space-y-5">
              
              {/* Description */}
              {selectedProduct.descripcion && (
                <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                  <h4 className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">Descripción Larga</h4>
                  <p className="text-xs text-neutral-600 leading-relaxed font-semibold">{selectedProduct.descripcion}</p>
                </div>
              )}

              {/* Prices Grid */}
              <div>
                <h4 className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2.5">
                  {isAdmin ? 'Estructura de Precios y Costos' : 'Estructura de Precios al Público'}
                </h4>
                <div className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
                  {isAdmin && (
                    <div className="bg-neutral-50 rounded-2xl p-3 border border-neutral-100 text-center">
                      <span className="text-[9px] text-neutral-400 uppercase font-extrabold tracking-wide">Costo Compra</span>
                      <p className="text-sm font-black text-neutral-600 mt-1">
                        {selectedProduct.precio_compra ? `Bs ${Number(selectedProduct.precio_compra).toFixed(2)}` : 'N/D'}
                      </p>
                    </div>
                  )}
                  <div className="bg-neutral-50 rounded-2xl p-3 border border-neutral-100 text-center">
                    <span className="text-[9px] text-neutral-400 uppercase font-extrabold tracking-wide">Precio Venta</span>
                    <p className="text-sm font-black text-neutral-800 mt-1">
                      Bs {Number(selectedProduct.precio_venta_base || selectedProduct.precio_venta).toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-neutral-50 rounded-2xl p-3 border border-neutral-100 text-center">
                    <span className="text-[9px] text-neutral-400 uppercase font-extrabold tracking-wide">Alquiler Base</span>
                    <p className={`text-sm font-black mt-1 ${selectedProduct.permite_alquiler && selectedProduct.precio_alquiler_base ? 'text-amber-700' : 'text-neutral-400'}`}>
                      {selectedProduct.permite_alquiler && selectedProduct.precio_alquiler_base 
                        ? `Bs ${Number(selectedProduct.precio_alquiler_base).toFixed(2)}` 
                        : 'No Alquila'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Stock Detail (Variants or Pieces Table) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                    {selectedProduct.tipo_manejo === 'stock' ? 'Variaciones de Talla/Color' : 'Unidades Físicas (Piezas)'}
                  </h4>
                  <span className="text-[9px] bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full font-bold">
                    Alerta Stock Mínimo: {selectedProduct.stock_minimo ?? 2} u.
                  </span>
                </div>

                {/* Display Variants Table */}
                {selectedProduct.tipo_manejo === 'stock' ? (
                  Array.isArray(selectedProduct.variantes) && selectedProduct.variantes.filter(v => v.activo !== false && v.activo !== 0).length > 0 ? (
                    <div className="border border-neutral-200/80 rounded-2xl overflow-x-auto shadow-2xs bg-white">
                      <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                        <thead>
                          <tr className="bg-neutral-50/80 border-b border-neutral-200/80 text-neutral-400 font-bold uppercase tracking-wider text-[9px]">
                            <th className="py-2.5 px-3 whitespace-nowrap">Talla / Variación</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Código Barra</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">Stock</th>
                            {isAdmin && <th className="py-2.5 px-3 text-right whitespace-nowrap">Precio Compra</th>}
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Precio Venta</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap w-16">Etiqueta</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedProduct.variantes.filter(v => v.activo !== false && v.activo !== 0).map(v => {
                            const pCompraVar = v.precio_compra || selectedProduct.precio_compra;
                            const pVentaVar = v.precio_venta || selectedProduct.precio_venta_base || selectedProduct.precio_venta;

                            return (
                              <tr key={v.id || v.id_variante} className="border-b border-neutral-100/70 hover:bg-neutral-50/60 font-semibold text-neutral-700 transition-colors">
                                <td className="py-2.5 px-3 text-neutral-800 font-bold">
                                  <div className="flex items-center space-x-2">
                                    {(v.color_hex || v.color?.codigo_hex) && (
                                      <span className="w-3 h-3 rounded-full border border-black/10 shrink-0 shadow-2xs" style={{ backgroundColor: v.color_hex || v.color?.codigo_hex }} />
                                    )}
                                    <span className="truncate">
                                      {v.talla || v.color_nombre || v.color?.nombre
                                        ? `${v.talla ? `Talla ${v.talla}` : ''} ${v.color_nombre || v.color?.nombre ? `- ${v.color_nombre || v.color?.nombre}` : ''}`.trim()
                                        : 'Talla Única · Color Estándar'}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-mono text-neutral-500 font-bold text-[10px] whitespace-nowrap">
                                  {v.codigo_barra || v.codigo || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-center font-black text-neutral-800 whitespace-nowrap">
                                  {(v.stock_actual ?? v.stock ?? 0)} u.
                                </td>
                                {isAdmin && (
                                  <td className="py-2.5 px-3 text-right font-bold text-neutral-500 font-mono whitespace-nowrap">
                                    {pCompraVar > 0 ? `Bs ${Number(pCompraVar).toFixed(2)}` : '-'}
                                  </td>
                                )}
                                <td className="py-2.5 px-3 text-right font-black text-neutral-800 font-mono whitespace-nowrap">
                                  Bs {Number(pVentaVar || 0).toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handlePrintBarcode({ producto: selectedProduct, variante: v })}
                                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-neutral-100 hover:bg-[#E31E24] text-neutral-600 hover:text-white transition-all cursor-pointer shadow-2xs"
                                    title="Imprimir etiqueta para esta talla/variante"
                                  >
                                    <Printer size={13} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                      <p className="text-[10px] font-bold text-neutral-400">Sin variaciones registradas</p>
                    </div>
                  )
                ) : (
                  /* Display Unique Pieces Table */
                  Array.isArray(piezasState) && piezasState.length > 0 ? (
                    <div className="border border-neutral-200/80 rounded-2xl overflow-x-auto shadow-2xs bg-white">
                      <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                        <thead>
                          <tr className="bg-neutral-50/80 border-b border-neutral-200/80 text-neutral-400 font-bold uppercase tracking-wider text-[9px]">
                            <th className="py-2.5 px-3 whitespace-nowrap">SKU / Pieza</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Atributos</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">Estado Alquiler</th>
                            {isAdmin && <th className="py-2.5 px-3 text-right whitespace-nowrap">Precio Compra</th>}
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Precio Venta</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap w-16">Etiqueta</th>
                          </tr>
                        </thead>
                        <tbody>
                          {piezasState.map(pu => {
                            const pCompraPu = pu.precio_compra || selectedProduct.precio_compra;
                            const pVentaPu = pu.precio_venta || selectedProduct.precio_venta_base || selectedProduct.precio_venta;
                            const pieceId = pu.id || pu.id_pieza;
                            const estadoActual = (pu.estado || 'disponible').toLowerCase();
                            const isUpdating = updatingPiezaId === pieceId;

                            return (
                              <tr key={pieceId} className="border-b border-neutral-100/70 hover:bg-neutral-50/60 font-semibold text-neutral-700 transition-colors">
                                <td className="py-2.5 px-3 font-mono font-bold text-neutral-600 whitespace-nowrap">{pu.codigo_barra || pu.codigo}</td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center space-x-2">
                                    {(pu.color_hex || pu.color?.codigo_hex) && (
                                      <span className="w-3 h-3 rounded-full border border-black/10 shrink-0 shadow-2xs" style={{ backgroundColor: pu.color_hex || pu.color?.codigo_hex }} />
                                    )}
                                    <span className="truncate">{pu.talla ? `Talla ${pu.talla}` : ''} {pu.color_nombre || pu.color?.nombre ? `- ${pu.color_nombre || pu.color?.nombre}` : ''}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  {/* Selector rápido o badge con cambio de estado */}
                                  <div className="inline-flex items-center gap-1.5">
                                    {!canEdit ? (
                                      <span
                                        className={`text-[10px] font-extrabold uppercase rounded-full border px-2 py-0.5 inline-block select-none ${
                                          estadoActual === 'disponible'
                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                            : estadoActual === 'baja'
                                            ? 'bg-neutral-200 text-neutral-800 border-neutral-400 font-black'
                                            : estadoActual === 'en_mantenimiento' || estadoActual === 'mantenimiento'
                                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                                            : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                                        }`}
                                      >
                                        {estadoActual.toUpperCase()}
                                      </span>
                                    ) : (
                                      <select
                                        disabled={isUpdating || estadoActual === 'vendida' || estadoActual === 'alquilada'}
                                        value={estadoActual}
                                        onChange={(e) => handleCambiarEstadoPieza(pieceId, e.target.value)}
                                        className={`text-[10px] font-extrabold uppercase rounded-full border px-2 py-0.5 cursor-pointer outline-none transition-all ${
                                          estadoActual === 'disponible'
                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                            : estadoActual === 'baja'
                                            ? 'bg-neutral-200 text-neutral-800 border-neutral-400 font-black'
                                            : estadoActual === 'en_mantenimiento' || estadoActual === 'mantenimiento'
                                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                                            : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                                        } ${isUpdating ? 'opacity-50 pointer-events-none' : ''}`}
                                        title={estadoActual === 'vendida' || estadoActual === 'alquilada' ? 'Estado gestionado por venta/alquiler' : 'Cambiar estado de esta pieza'}
                                      >
                                        <option value="disponible">DISPONIBLE</option>
                                        <option value="en_mantenimiento">MANTENIMIENTO</option>
                                        <option value="baja">BAJA</option>
                                        {(estadoActual === 'vendida' || estadoActual === 'alquilada' || estadoActual === 'reservada') && (
                                          <option value={estadoActual} disabled>{estadoActual.toUpperCase()}</option>
                                        )}
                                      </select>
                                    )}
                                  </div>
                                </td>
                                {isAdmin && (
                                  <td className="py-2.5 px-3 text-right font-bold text-neutral-500 font-mono whitespace-nowrap">
                                    {pCompraPu > 0 ? `Bs ${Number(pCompraPu).toFixed(2)}` : '-'}
                                  </td>
                                )}
                                <td className="py-2.5 px-3 text-right font-black text-neutral-800 font-mono whitespace-nowrap">
                                  Bs {Number(pVentaPu || 0).toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handlePrintBarcode({ producto: selectedProduct, pieza: pu })}
                                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-neutral-100 hover:bg-[#E31E24] text-neutral-600 hover:text-white transition-all cursor-pointer shadow-2xs"
                                    title="Imprimir etiqueta para esta pieza única"
                                  >
                                    <Printer size={13} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                      <p className="text-[10px] font-bold text-neutral-400">Sin piezas físicas registradas</p>
                    </div>
                  )
                )}
              </div>

              {/* Auditoría Info */}
              <div className="pt-3 border-t border-neutral-100 text-[10px] text-neutral-400 flex items-center justify-between font-bold">
                <div className="flex items-center space-x-1">
                  <UserCheck size={12} />
                  <span>Creado por: {selectedProduct.creado_por?.nombre || 'Admin'}</span>
                </div>
                {selectedProduct.creado_en && (
                  <span>Registrado: {new Date(selectedProduct.creado_en).toLocaleDateString()}</span>
                )}
              </div>

            </div>
          </div>
        </div>
      ) : (
        <div className="py-12 text-center">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-xs font-bold text-neutral-500 mt-3">No se pudo cargar la información del producto.</p>
        </div>
      )}

      {/* Batch Print Labels Modal on Demand */}
      {showBatchModal && selectedProduct && (
        <ImprimirEtiquetasModal
          isOpen={showBatchModal}
          onClose={() => {
            setShowBatchModal(false);
            setPrintTarget(null);
          }}
          producto={selectedProduct}
          initialTarget={printTarget}
          title={printTarget?.variante ? `Etiqueta — Talla ${printTarget.variante.talla || ''}` : "Imprimir Etiquetas"}
        />
      )}

      {selectedProduct && (
        <div style={{ position: 'fixed', left: '-9999px', top: '0', opacity: 0, pointerEvents: 'none', zIndex: -100 }}>
          <div id="react-product-label-print">
            <BarcodeLabelTemplate 
              producto={printTarget?.producto || selectedProduct} 
              variante={printTarget?.variante || null}
              pieza={printTarget?.pieza || null}
            />
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ProductoDetailModal;
