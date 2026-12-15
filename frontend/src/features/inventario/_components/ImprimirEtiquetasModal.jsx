import React, { useState, useEffect, useMemo } from 'react';
import { Printer, X, Tag, CheckCircle2, Plus, Minus, PackageCheck, Settings2, RefreshCw } from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import Button from '../../../shared/ui/Button';
import BarcodeLabelTemplate from '../../../shared/components/ui/BarcodeLabelTemplate';
import { printBarcodeLabel } from '../../../shared/utils/printThermal';
import { printLabelsDirect } from '../../../shared/utils/directThermalPrinter';
import { imprimirEtiquetasQZ, imprimirEtiquetasPixelQZ, generarHtmlEtiquetas, generarListaHtmlEtiquetas, isQZActivo, conectarQZ, obtenerImpresorasQZ } from '../../../services/hardware/qzTrayService';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';

/**
 * ImprimirEtiquetasModal Component
 * 
 * Modal para confirmación e impresión masiva de etiquetas adhesivas (50mm x 25mm).
 * Se abre automáticamente tras guardar un producto o a petición del usuario.
 * Genera etiquetas según la cantidad en stock de cada variante/pieza.
 */
const ImprimirEtiquetasModal = ({
  isOpen,
  onClose,
  producto = null,
  initialTarget = null,
  title = "Imprimir Etiquetas de Código de Barras"
}) => {
  const { showToast } = useToast();
  const [cantidades, setCantidades] = useState({});
  const [imprimiendo, setImprimiendo] = useState(false);

  // Estados de configuración de impresora en Backend
  const [assignedLabelPrinter, setAssignedLabelPrinter] = useState(
    localStorage.getItem('assigned_label_printer') || 'DP30S Label Printer'
  );
  const [impresorasDisponibles, setImpresorasDisponibles] = useState([]);
  const [cargandoImpresoras, setCargandoImpresoras] = useState(false);
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [showConfigPanel, setShowConfigPanel] = useState(false);

  // Cargar configuración de impresora guardada en el backend al abrir
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const fetchConfig = async () => {
      try {
        const res = await api.hardware.obtenerConfig();
        if (isMounted && res.data?.data?.impresora_etiquetas) {
          const printerFromBackend = res.data.data.impresora_etiquetas;
          setAssignedLabelPrinter(printerFromBackend);
          localStorage.setItem('assigned_label_printer', printerFromBackend);
        }
      } catch (err) {
        console.warn('Error al cargar config de hardware del backend:', err);
      }
    };

    fetchConfig();
    return () => { isMounted = false; };
  }, [isOpen]);

  // Cargar lista de impresoras físicas de Windows
  const cargarImpresoras = async (refresh = false) => {
    setCargandoImpresoras(true);
    try {
      // 1. Intentar primero con QZ Tray (detecta directamente las impresoras de Windows)
      const qzPrinters = await obtenerImpresorasQZ();
      if (qzPrinters && qzPrinters.length > 0) {
        setImpresorasDisponibles(qzPrinters.map(p => ({
          name: typeof p === 'string' ? p : p.name,
          source: 'qz_tray'
        })));
        return;
      }

      // 2. Fallback: Backend hardware service
      const res = await api.hardware.obtenerImpresoras(refresh);
      const list = res.data?.available_devices || [];
      const printersOnly = list.filter(d => d.category === 'printer' || d.source === 'windows_printer');
      setImpresorasDisponibles(printersOnly);
    } catch (err) {
      console.warn('Error al listar impresoras:', err);
    } finally {
      setCargandoImpresoras(false);
    }
  };

  // Guardar impresora seleccionada en el backend
  const handleGuardarImpresora = async (nombreImpresora) => {
    if (!nombreImpresora) return;
    setGuardandoConfig(true);
    try {
      await api.hardware.guardarConfig({ impresora_etiquetas: nombreImpresora });
      await api.hardware.establecerPredeterminada(nombreImpresora);
      setAssignedLabelPrinter(nombreImpresora);
      localStorage.setItem('assigned_label_printer', nombreImpresora);
      showToast(`Impresora guardada en el servidor: ${nombreImpresora}`, 'success');
      setShowConfigPanel(false);
    } catch (err) {
      console.error(err);
      showToast('Error al guardar configuración de impresora en el servidor.', 'error');
    } finally {
      setGuardandoConfig(false);
    }
  };

  // Inicializar cantidades de etiquetas con el stock disponible de cada variante o pieza
  useEffect(() => {
    if (!producto) {
      setCantidades({});
      return;
    }

    const initMap = {};
    if (producto.tipo_manejo === 'stock' && producto.variantes?.length) {
      const targetVarId = initialTarget?.variante?.id || initialTarget?.variante?.id_variante;
      producto.variantes.forEach(v => {
        const key = `var-${v.id || v.id_variante}`;
        if (targetVarId) {
          // Si se seleccionó una variante específica desde la tabla, solo esa tiene 1 etiqueta inicialmente
          initMap[key] = (v.id || v.id_variante) === targetVarId ? 1 : 0;
        } else {
          const stockVal = parseInt(v.stock_actual ?? v.stock ?? 1, 10);
          initMap[key] = Math.max(1, isNaN(stockVal) ? 1 : stockVal);
        }
      });
    } else if (producto.piezas_unicas?.length) {
      const targetPiezaId = initialTarget?.pieza?.id || initialTarget?.pieza?.id_pieza;
      producto.piezas_unicas.forEach(pu => {
        const key = `pu-${pu.id || pu.id_pieza}`;
        if (targetPiezaId) {
          initMap[key] = (pu.id || pu.id_pieza) === targetPiezaId ? 1 : 0;
        } else {
          initMap[key] = 1; // Las piezas únicas son de 1 unidad cada una
        }
      });
    } else {
      initMap['prod-base'] = 1;
    }

    setCantidades(initMap);
  }, [producto, initialTarget]);

  const handleQtyChange = (key, val) => {
    setCantidades(prev => ({
      ...prev,
      [key]: Math.max(0, parseInt(val || 0, 10))
    }));
  };

  // Construir array plano con todas las etiquetas a imprimir según las cantidades configuradas
  const etiquetasAImprimir = useMemo(() => {
    if (!producto) return [];
    const list = [];

    if (producto.tipo_manejo === 'stock' && producto.variantes?.length) {
      producto.variantes.forEach(v => {
        const key = `var-${v.id || v.id_variante}`;
        const count = cantidades[key] ?? 1;
        for (let i = 0; i < count; i++) {
          list.push({
            id: `${key}-${i}`,
            producto,
            variante: v,
            pieza: null
          });
        }
      });
    } else if (producto.piezas_unicas?.length) {
      producto.piezas_unicas.forEach(pu => {
        const key = `pu-${pu.id || pu.id_pieza}`;
        const count = cantidades[key] ?? 1;
        for (let i = 0; i < count; i++) {
          list.push({
            id: `${key}-${i}`,
            producto,
            variante: null,
            pieza: pu
          });
        }
      });
    } else {
      const count = cantidades['prod-base'] ?? 1;
      for (let i = 0; i < count; i++) {
        list.push({
          id: `base-${i}`,
          producto,
          variante: null,
          pieza: null
        });
      }
    }

    return list;
  }, [producto, cantidades]);

  const totalEtiquetas = etiquetasAImprimir.length;

  const handlePrintAll = async (isDirect = true) => {
    if (totalEtiquetas === 0) return;
    setImprimiendo(true);

    const safetyTimer = setTimeout(() => {
      setImprimiendo(false);
    }, 15000);

    // CASO A: Diálogo Navegador solicitado explícitamente (isDirect === false)
    if (!isDirect) {
      try {
        await printBarcodeLabel('batch-product-labels-container', {
          printerName: assignedLabelPrinter,
          skipCheck: true,
          onComplete: () => {
            clearTimeout(safetyTimer);
            setImprimiendo(false);
            onClose();
          }
        });
      } catch (err) {
        clearTimeout(safetyTimer);
        console.warn("Error en diálogo de impresión:", err);
        setImprimiendo(false);
      }
      return;
    }

    // CASO B: Impresión Directa (isDirect === true)
    // Se envía exclusivamente a QZ Tray para impresión física directa (sin diálogo web de Chrome)
    try {
      const qzConectado = await conectarQZ();
      if (qzConectado) {
        const htmlPages = generarListaHtmlEtiquetas('batch-product-labels-container');
        await imprimirEtiquetasQZ(etiquetasAImprimir, assignedLabelPrinter, htmlPages);
        clearTimeout(safetyTimer);
        showToast(`¡${totalEtiquetas} etiquetas enviadas a ${assignedLabelPrinter} vía QZ Tray!`, 'success');
        setImprimiendo(false);
        onClose();
        return;
      } else {
        clearTimeout(safetyTimer);
        showToast('No se pudo conectar a QZ Tray en Windows. Revisa que QZ Tray esté abierto o usa "Diálogo Navegador".', 'error');
        setImprimiendo(false);
        return;
      }
    } catch (qzErr) {
      clearTimeout(safetyTimer);
      console.warn("Fallo o no configurado QZ Tray:", qzErr);
      if (qzErr?.message?.includes('Cannot find printer')) {
        showToast(`No se encontró "${assignedLabelPrinter}" en Windows. Selecciona tu impresora en Configurar Impresora.`, 'warning');
        setShowConfigPanel(true);
        cargarImpresoras();
      } else {
        showToast(`Error de impresión directa en QZ Tray: ${qzErr?.message || 'Error desconocido'}`, 'error');
      }
      setImprimiendo(false);
      return;
    }
  };

  if (!isOpen || !producto) return null;

  const nombreProducto = producto.nombre || producto.nombre_p || 'Producto';
  const marcaProducto = producto.marca?.nombre || producto.marca || 'GIANNA';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      closeOnBackdrop={false}
      title={
        <div className="flex items-center justify-between w-full pr-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center text-[#E31E24]">
              <Tag size={17} />
            </div>
            <div>
              <h3 className="text-sm font-black text-neutral-900 tracking-tight">{title}</h3>
              <p className="text-[11px] text-neutral-400 font-bold">
                Formato exacto 50mm x 25mm · Impresora Servidor: <span className="text-neutral-700 font-extrabold">{assignedLabelPrinter}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowConfigPanel(prev => !prev);
              if (!showConfigPanel && impresorasDisponibles.length === 0) {
                cargarImpresoras();
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 text-xs font-bold transition-all cursor-pointer shadow-2xs"
            title="Cambiar impresora y guardar configuración en el servidor"
          >
            <Settings2 size={14} className="text-[#E31E24]" />
            <span>Configurar Impresora</span>
          </button>
        </div>
      }
      footer={
        <div className="flex items-center justify-between w-full gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={imprimiendo}
            className="text-xs font-bold text-neutral-600 rounded-xl px-4 py-2.5"
          >
            Omitir / Cerrar
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handlePrintAll(false)}
              disabled={imprimiendo || totalEtiquetas === 0}
              className="text-xs font-bold text-neutral-700 hover:bg-neutral-100 rounded-xl px-3.5 py-2.5 border border-neutral-200"
              title="Abrir ventana de diálogo de Windows si necesitas cambiar de impresora o ajustar manualmente"
            >
              Diálogo Navegador
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={() => handlePrintAll(true)}
              disabled={imprimiendo || totalEtiquetas === 0}
              className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-extrabold text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-md shadow-[#E31E24]/20 cursor-pointer disabled:opacity-50"
            >
              {imprimiendo ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block" />
              ) : (
                <Printer size={15} />
              )}
              <span>
                {imprimiendo ? 'Imprimiendo...' : `Imprimir Directo (${totalEtiquetas} ${totalEtiquetas === 1 ? 'etiqueta' : 'etiquetas'})`}
              </span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs font-sans">
        
        {/* PANEL DESPLEGABLE: CONFIGURACIÓN PERMANENTE DE IMPRESORA EN BACKEND */}
        {showConfigPanel && (
          <div className="bg-neutral-50 border border-neutral-200/90 rounded-2xl p-3.5 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2 size={15} className="text-neutral-700" />
                <h4 className="font-bold text-neutral-800 text-xs">
                  Selección de Impresora de Etiquetas (QZ Tray / Windows)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => cargarImpresoras(true)}
                disabled={cargandoImpresoras}
                className="flex items-center gap-1 text-[11px] font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
                title="Detectar nuevas impresoras conectadas en Windows"
              >
                <RefreshCw size={11} className={cargandoImpresoras ? 'animate-spin' : ''} />
                <span>Escanear</span>
              </button>
            </div>

            <p className="text-[11px] text-neutral-500">
              Selecciona la impresora asignada para etiquetas adhesivas. El nombre quedará guardado para emitir impresiones directas sin confirmaciones.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
              <select
                value={assignedLabelPrinter}
                onChange={(e) => setAssignedLabelPrinter(e.target.value)}
                className="flex-1 bg-white border border-neutral-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-neutral-800 focus:outline-none focus:border-[#E31E24]"
              >
                {impresorasDisponibles.length === 0 ? (
                  <option value={assignedLabelPrinter}>{assignedLabelPrinter} (Actual)</option>
                ) : (
                  impresorasDisponibles.map(p => (
                    <option key={p.id || p.name} value={p.name}>
                      {p.name} {p.status ? `(${p.status})` : ''}
                    </option>
                  ))
                )}
              </select>

              <Button
                type="button"
                onClick={() => handleGuardarImpresora(assignedLabelPrinter)}
                disabled={guardandoConfig}
                className="bg-neutral-800 hover:bg-neutral-900 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl shrink-0 cursor-pointer"
              >
                {guardandoConfig ? 'Guardando...' : 'Fijar Impresora'}
              </Button>
            </div>
          </div>
        )}

        {/* Banner de Producto Guardado con Éxito */}
        <div className="bg-neutral-50 border border-neutral-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block">Producto</span>
            <h4 className="text-sm font-black text-neutral-800">{nombreProducto}</h4>
            <span className="text-[10px] font-bold text-neutral-500">{marcaProducto}</span>
          </div>
          <div className="text-right bg-white border border-neutral-200 px-3 py-1.5 rounded-xl shadow-2xs">
            <span className="text-[9px] font-bold text-neutral-400 uppercase block">Total a Imprimir</span>
            <span className="text-sm font-black text-[#E31E24]">{totalEtiquetas} u.</span>
          </div>
        </div>

        {/* Lista de Variantes o Piezas con Ajuste de Cantidad */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
              Variaciones y Cantidades de Etiquetas
            </span>
            <span className="text-[10px] text-neutral-400 font-semibold">
              (Ajusta la cantidad si deseas imprimir más o menos)
            </span>
          </div>

          <div className="max-h-[260px] overflow-y-auto border border-neutral-200/80 rounded-2xl divide-y divide-neutral-100 bg-white">
            {producto.tipo_manejo === 'stock' && producto.variantes?.length ? (
              producto.variantes.map(v => {
                const key = `var-${v.id || v.id_variante}`;
                const currentQty = cantidades[key] ?? 1;
                const tallaTxt = v.talla || 'Única';
                const colorTxt = v.color_nombre || v.color?.nombre || v.color || 'Estándar';
                const barcode = v.codigo_barra || v.codigo || '—';

                return (
                  <div key={key} className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-50/60 transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(v.color_hex || v.color?.codigo_hex) && (
                        <span 
                          className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0 shadow-xs" 
                          style={{ backgroundColor: v.color_hex || v.color?.codigo_hex }} 
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-neutral-800 text-xs truncate">
                          Talla {tallaTxt} · {colorTxt}
                        </p>
                        <p className="font-mono text-[10px] text-neutral-400 font-semibold">
                          Código: {barcode} · Stock: {v.stock_actual ?? v.stock ?? 1} u.
                        </p>
                      </div>
                    </div>

                    {/* Selector de cantidad */}
                    <div className="flex items-center gap-1 bg-neutral-100/80 p-0.5 rounded-xl border border-neutral-200/70 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQtyChange(key, currentQty - 1)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-neutral-600 hover:bg-white hover:text-black transition-all cursor-pointer"
                        title="Disminuir"
                      >
                        <Minus size={11} strokeWidth={2.5} />
                      </button>
                      <input
                        type="number"
                        min="0"
                        value={currentQty}
                        onChange={(e) => handleQtyChange(key, e.target.value)}
                        className="w-8 text-center text-xs font-black text-neutral-800 bg-transparent border-0 outline-none p-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleQtyChange(key, currentQty + 1)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-neutral-600 hover:bg-white hover:text-black transition-all cursor-pointer"
                        title="Aumentar"
                      >
                        <Plus size={11} strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : producto.piezas_unicas?.length ? (
              producto.piezas_unicas.map(pu => {
                const key = `pu-${pu.id || pu.id_pieza}`;
                const currentQty = cantidades[key] ?? 1;
                const barcode = pu.codigo_barra || pu.codigo || '—';

                return (
                  <div key={key} className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-50/60 transition-colors">
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-800 text-xs truncate">
                        Pieza: {barcode} ({pu.talla ? `Talla ${pu.talla}` : 'Única'} - {pu.color_nombre || pu.color || 'Estándar'})
                      </p>
                      <p className="text-[10px] text-neutral-400 font-semibold">
                        Estado: {pu.estado || 'disponible'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 bg-neutral-100/80 p-0.5 rounded-xl border border-neutral-200/70 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQtyChange(key, currentQty - 1)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-neutral-600 hover:bg-white hover:text-black transition-all cursor-pointer"
                      >
                        <Minus size={11} strokeWidth={2.5} />
                      </button>
                      <input
                        type="number"
                        min="0"
                        value={currentQty}
                        onChange={(e) => handleQtyChange(key, e.target.value)}
                        className="w-8 text-center text-xs font-black text-neutral-800 bg-transparent border-0 outline-none p-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleQtyChange(key, currentQty + 1)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-neutral-600 hover:bg-white hover:text-black transition-all cursor-pointer"
                      >
                        <Plus size={11} strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-neutral-400">
                <p className="font-bold text-xs">Etiqueta general del producto</p>
              </div>
            )}
          </div>
        </div>

        {/* Contenedor de Etiquetas para Impresión Física (Calibrado 50mm x 25mm) */}
        <div 
          className="label-print-portal"
          style={{
            position: 'absolute',
            width: '50mm',
            height: '0px',
            overflow: 'hidden',
            opacity: 0.01,
            pointerEvents: 'none',
            top: 0,
            left: 0,
          }}
        >
          <div id="batch-product-labels-container">
            {etiquetasAImprimir.map(item => (
              <BarcodeLabelTemplate
                key={item.id}
                producto={item.producto}
                variante={item.variante}
                pieza={item.pieza}
              />
            ))}
          </div>
        </div>

      </div>
    </Modal>
  );
};

export default ImprimirEtiquetasModal;
