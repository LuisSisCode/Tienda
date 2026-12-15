import React, { useState, useEffect } from 'react';
import Modal from '../../shared/ui/Modal';
import Button from '../../shared/ui/Button';
import DressPlaceholder from '../../shared/components/ui/DressPlaceholder';
import alquileresService from '../../services/modules/alquileres.service';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import aprobacionesService from '../../services/modules/aprobaciones.service';
import { 
  CheckCircle, 
  AlertTriangle, 
  DollarSign, 
  ShieldCheck, 
  User, 
  Shirt, 
  ChevronDown, 
  ChevronUp 
} from 'lucide-react';

const DevolucionAlquilerModal = ({ isOpen, onClose, alquiler, onSuccess }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = Boolean(
    user?.is_admin || 
    user?.roles?.some(r => (typeof r === 'string' ? r : r?.nombre)?.toLowerCase() === 'administrador')
  );

  const [alquilerFull, setAlquilerFull] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [imageErrors, setImageErrors] = useState({});

  const [detallesDevolucion, setDetallesDevolucion] = useState([]);
  const [multaRetraso, setMultaRetraso] = useState('0.00');
  const [multaDanio, setMultaDanio] = useState('0.00');
  const [devuelveGarantia, setDevuelveGarantia] = useState(true);

  const [showFullContractDetails, setShowFullContractDetails] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [justificacionMulta, setJustificacionMulta] = useState('');

  useEffect(() => {
    if (alquiler && isOpen) {
      const id = alquiler.id || alquiler.id_alquiler;
      setLoadingDetails(true);
      setErrorMsg('');
      setJustificacionMulta('');

      alquileresService.obtener(id)
        .then(res => {
          const data = res.data?.data || res.data;
          setAlquilerFull(data);
          
          const rawDetalles = data.detalles || [];
          const mappedDetails = rawDetalles.map(d => ({
            id_pieza: d.id_pieza || d.pieza?.id,
            nombre: d.pieza?.producto?.nombre || d.pieza?.producto?.nombre_p || d.pieza?.nombre || (d.pieza?.codigo_barra ? `Prenda (${d.pieza.codigo_barra})` : 'Prenda'),
            codigo_barra: d.pieza?.codigo_barra || '',
            talla: d.pieza?.talla || 'Única',
            color: d.pieza?.color || 'Varios',
            imagen_url: d.pieza?.imagen_url || null,
            condicion_entrega: d.condicion_entrega || 'Excelente estado',
            condicion_devolucion: 'Buen estado, limpia',
          }));

          setDetallesDevolucion(mappedDetails);
          
          let initialRetraso = 0;
          if (data.fecha_devolucion_estimada) {
            const fechaEstimadaObj = new Date(data.fecha_devolucion_estimada);
            const diffMs = new Date().getTime() - fechaEstimadaObj.getTime();
            if (diffMs > 0) {
              const dias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
              initialRetraso = dias * 50;
            }
          }
          
          setMultaRetraso(initialRetraso.toFixed(2));
          setMultaDanio('0.00');
          setDevuelveGarantia(true);
        })
        .catch(err => {
          console.error("Error al obtener detalle completo del alquiler:", err);
          // Fallback to prop if fetch fails
          setAlquilerFull(alquiler);
          const rawDetalles = alquiler.detalles || [];
          const mappedDetails = rawDetalles.map(d => ({
            id_pieza: d.id_pieza || d.pieza?.id,
            nombre: d.pieza?.producto?.nombre || d.pieza?.producto?.nombre_p || d.pieza?.nombre || (d.pieza?.codigo_barra ? `Prenda (${d.pieza.codigo_barra})` : 'Prenda'),
            codigo_barra: d.pieza?.codigo_barra || '',
            talla: d.pieza?.talla || 'Única',
            color: d.pieza?.color || 'Varios',
            imagen_url: d.pieza?.imagen_url || null,
            condicion_entrega: d.condicion_entrega || 'Excelente estado',
            condicion_devolucion: 'Buen estado, limpia',
          }));
          setDetallesDevolucion(mappedDetails);
          
          let initialRetraso = 0;
          if (alquiler.fecha_devolucion_estimada) {
            const fechaEstimadaObj = new Date(alquiler.fecha_devolucion_estimada);
            const diffMs = new Date().getTime() - fechaEstimadaObj.getTime();
            if (diffMs > 0) {
              const dias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
              initialRetraso = dias * 50;
            }
          }
          setMultaRetraso(initialRetraso.toFixed(2));
        })
        .finally(() => setLoadingDetails(false));
    } else {
      setAlquilerFull(null);
      setDetallesDevolucion([]);
    }
  }, [alquiler, isOpen]);

  if (!alquiler) return null;

  const targetAlquiler = alquilerFull || alquiler;

  // Calculate delay status
  const fechaEstimadaObj = targetAlquiler.fecha_devolucion_estimada ? new Date(targetAlquiler.fecha_devolucion_estimada) : null;
  const estaAtrasado = targetAlquiler.estado === 'atrasado' || 
    (targetAlquiler.estado === 'activo' && fechaEstimadaObj && fechaEstimadaObj < new Date());

  let standardRetraso = 0;
  if (fechaEstimadaObj) {
    const diffMs = new Date().getTime() - fechaEstimadaObj.getTime();
    if (diffMs > 0) {
      const dias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      standardRetraso = dias * 50;
    }
  }

  const isWaiverRequested = !isAdmin && parseFloat(multaRetraso) !== standardRetraso;

  const formattedFechaInicio = targetAlquiler.fecha_alquiler 
    ? new Date(targetAlquiler.fecha_alquiler).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'N/A';

  const formattedFechaEstimada = fechaEstimadaObj
    ? fechaEstimadaObj.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'N/A';

  const handleCondicionChange = (idPieza, value) => {
    setDetallesDevolucion(prev => prev.map(d => {
      if (d.id_pieza === idPieza) {
        return { ...d, condicion_devolucion: value };
      }
      return d;
    }));
  };

  const handleConfirmDevolucion = async () => {
    setErrorMsg('');

    if (detallesDevolucion.length === 0) {
      setErrorMsg('No hay prendas especificadas para devolver en este contrato.');
      return;
    }

    if (isWaiverRequested && !justificacionMulta.trim()) {
      setErrorMsg('La justificación es obligatoria para exonerar/ajustar la multa.');
      return;
    }

    setSubmitting(true);

    const payload = {
      multa_retraso: parseFloat(multaRetraso) || 0,
      multa_danio: parseFloat(multaDanio) || 0,
      devuelve_garantia: devuelveGarantia,
      detalles: detallesDevolucion.map(d => ({
        id_pieza: d.id_pieza,
        condicion_devolucion: d.condicion_devolucion || 'Buen estado',
      })),
    };

    try {
      const res = await alquileresService.registrarDevolucion(targetAlquiler.id || targetAlquiler.id_alquiler, payload);
      const alquilerDevuelto = res.data?.data || res.data;

      if (isWaiverRequested) {
        await aprobacionesService.crear(
          'ajuste_multa',
          user?.nombre_completo || 'Usuario',
          `Ajuste de multa de retraso: Bs ${standardRetraso.toFixed(2)} a Bs ${parseFloat(multaRetraso).toFixed(2)}. Motivo: ${justificacionMulta}`,
          standardRetraso,
          parseFloat(multaRetraso),
          {
            id_alquiler: targetAlquiler.id || targetAlquiler.id_alquiler,
            cliente: targetAlquiler.cliente?.nombre || 'Cliente',
            multa_retraso: parseFloat(multaRetraso) || 0,
            multa_danio: parseFloat(multaDanio) || 0,
            devuelve_garantia: devuelveGarantia,
            detalles: detallesDevolucion.map(d => ({
              id_pieza: d.id_pieza,
              condicion_devolucion: d.condicion_devolucion || 'Buen estado',
            }))
          },
          'revertido'
        );
      }

      if (onSuccess) onSuccess(alquilerDevuelto);
      showToast(isWaiverRequested ? "Devolución registrada con ajuste de multa (historial registrado)." : "Devolución registrada con éxito.", "success");
      onClose();
    } catch (err) {
      console.error("Error registrando devolución:", err);
      setErrorMsg(err.response?.data?.message || 'Error al procesar la devolución del alquiler.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalMultas = (parseFloat(multaRetraso) || 0) + (parseFloat(multaDanio) || 0);

  const garantiaTipo = targetAlquiler.garantia?.tipo || 'efectivo';
  const garantiaMontoNum = parseFloat(targetAlquiler.garantia?.monto || 0);
  const garantiaDetalleTxt = targetAlquiler.garantia?.detalle || null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Registrar Devolución - Contrato #${targetAlquiler.id || targetAlquiler.id_alquiler}`}
      size="4xl"
    >
      <div className="space-y-5 font-sans text-xs select-none">

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 font-bold flex items-center space-x-2">
            <AlertTriangle size={16} className="shrink-0 text-red-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingDetails ? (
          <div className="p-8 text-center text-neutral-500 font-bold space-y-2">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p>Cargando información completa del contrato...</p>
          </div>
        ) : (
          <>
            {/* ─── HEADER DATOS PRINCIPALES DEL CONTRATO ───────────────────── */}
            <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <User size={16} className="text-primary" />
                  <div>
                    <span className="font-extrabold text-neutral-900 text-sm">{targetAlquiler.cliente?.nombre || 'Cliente General'}</span>
                    <span className="text-neutral-500 text-xs font-semibold ml-2">C.I: {targetAlquiler.cliente?.cedula_i || 'N/A'}</span>
                    {targetAlquiler.cliente?.telefono && <span className="text-neutral-400 text-xs ml-2">| Tel: {targetAlquiler.cliente.telefono}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFullContractDetails(!showFullContractDetails)}
                  className="text-primary hover:text-primary-dark font-bold text-xs flex items-center space-x-1 cursor-pointer"
                >
                  <span>{showFullContractDetails ? 'Ocultar detalle completo' : 'Ver detalle completo'}</span>
                  {showFullContractDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>

              {/* Detalle Plegable / Completo (Problema 2) */}
              {showFullContractDetails && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-200 text-center animate-fade-in">
                  <div>
                    <span className="block text-[10px] font-bold text-neutral-400 uppercase">Fecha Inicio</span>
                    <span className="font-extrabold text-neutral-800">{formattedFechaInicio}</span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold text-neutral-400 uppercase">Devolución Prevista</span>
                    <span className={`font-extrabold ${estaAtrasado ? 'text-red-600' : 'text-emerald-700'}`}>
                      {formattedFechaEstimada}
                      {estaAtrasado && <span className="text-[9px] block text-red-500 font-black">¡Atrasado!</span>}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold text-neutral-400 uppercase">Alquiler Cobrado</span>
                    <span className="font-extrabold text-neutral-900">
                      Bs {parseFloat(targetAlquiler.total_alquiler || 0).toFixed(2)}
                    </span>
                    <span className="block text-[9px] text-neutral-500">
                      Vía: {typeof targetAlquiler.metodo_pago === 'object' ? targetAlquiler.metodo_pago?.nombre : (targetAlquiler.metodo_pago || 'Efectivo')}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold text-neutral-400 uppercase">Garantía Guardada</span>
                    <span className="font-extrabold text-yellow-600 uppercase">
                      {garantiaTipo === 'efectivo' ? `Bs ${garantiaMontoNum.toFixed(2)} (Efectivo)` : garantiaTipo}
                    </span>
                    {garantiaDetalleTxt && (
                      <span className="block text-[9px] text-neutral-600 font-medium truncate" title={garantiaDetalleTxt}>
                        "{garantiaDetalleTxt}"
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ─── TABLA DE PRENDAS A DEVOLVER CON MINIATURA DE IMAGEN ───────── */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-neutral-800 flex items-center space-x-1.5 text-xs">
                <Shirt size={15} className="text-primary" />
                <span>Estado de Devolución por Prenda ({detallesDevolucion.length})</span>
              </h4>

              {detallesDevolucion.length > 0 ? (
                <div className="border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
                  <table className="w-full text-left">
                    <thead className="bg-neutral-100 text-neutral-600 font-bold text-[10px] uppercase border-b">
                      <tr>
                        <th className="p-3">Imagen / Prenda</th>
                        <th className="p-3">Entregado Como</th>
                        <th className="p-3">Estado de Devolución</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {detallesDevolucion.map(d => {
                        const hasError = imageErrors[d.id_pieza];
                        return (
                          <tr key={d.id_pieza} className="hover:bg-neutral-50">
                            {/* Miniatura de Imagen de Prenda */}
                            <td className="p-3 flex items-center space-x-3">
                              <div className="w-12 h-14 bg-[#F3F4F6] rounded-lg overflow-hidden border border-neutral-200 shrink-0 flex items-center justify-center relative p-0.5">
                                {d.imagen_url && !hasError ? (
                                  <img 
                                    src={d.imagen_url} 
                                    alt={d.nombre} 
                                    className="w-full h-full object-contain" 
                                    onError={() => setImageErrors(prev => ({ ...prev, [d.id_pieza]: true }))}
                                  />
                                ) : (
                                  <DressPlaceholder iconSize={20} showLabel={false} className="w-full h-full" />
                                )}
                              </div>
                            <div>
                              <div className="font-extrabold text-neutral-900">{d.nombre}</div>
                              <div className="text-[10px] text-neutral-500 font-semibold">
                                Talla: <strong>{d.talla}</strong> | Color: <strong>{d.color}</strong>
                              </div>
                              <div className="text-[10px] font-mono text-neutral-400 font-bold">Código: {d.codigo_barra}</div>
                            </div>
                          </td>

                          {/* Condición de Entrega Original */}
                          <td className="p-3 text-neutral-600 font-medium text-xs max-w-[180px]">
                            <span className="p-1.5 bg-neutral-100 rounded-lg border block text-[11px]">
                              {d.condicion_entrega || 'Excelente estado'}
                            </span>
                          </td>

                          {/* Input de Devolución */}
                          <td className="p-3">
                            <input
                              type="text"
                              value={d.condicion_devolucion}
                              onChange={(e) => handleCondicionChange(d.id_pieza, e.target.value)}
                              placeholder="Ej: Buen estado, limpia, con manchas..."
                              className="w-full p-2 border border-neutral-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-center text-red-600 font-bold text-xs">
                  No se encontraron prendas registradas en este contrato de alquiler.
                </div>
              )}
            </div>

            {/* ─── MULTAS Y DEVOLUCIÓN DE GARANTÍA ───────────────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-neutral-50 p-4 rounded-2xl border border-neutral-200">
              
              {/* Multas manuales */}
              <div className="space-y-2.5">
                <h4 className="font-extrabold text-neutral-800 flex items-center space-x-1.5 text-xs">
                  <DollarSign size={15} className="text-primary" />
                  <span>Multas / Recargos (Opcionales)</span>
                </h4>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-[10px] font-bold text-neutral-600">Multa por Retraso (Bs.)</label>
                    <span className="text-[10px] text-neutral-400 font-semibold">Previsto: {formattedFechaEstimada}</span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={multaRetraso}
                    onChange={(e) => setMultaRetraso(e.target.value)}
                    className="w-full p-2 border border-neutral-300 rounded-xl font-bold text-xs bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-neutral-600 mb-1">Multa por Daño / Mancha (Bs.)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={multaDanio}
                    onChange={(e) => setMultaDanio(e.target.value)}
                    className="w-full p-2 border border-neutral-300 rounded-xl font-bold text-xs bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                  />
                </div>
              </div>

              {/* Garantía Toggle con Monto Real (Problema 3) */}
              <div className="space-y-2.5 flex flex-col justify-between">
                <div>
                  <h4 className="font-extrabold text-neutral-800 flex items-center space-x-1.5 text-xs mb-2">
                    <ShieldCheck size={15} className="text-primary" />
                    <span>Devolución de Garantía</span>
                  </h4>

                  <div className="bg-white p-3.5 rounded-xl border border-neutral-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase">Garantía Guardada:</span>
                      <span className="font-extrabold text-neutral-800 uppercase">{garantiaTipo}</span>
                    </div>

                    {garantiaTipo === 'efectivo' ? (
                      <div className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200 font-bold">
                        Depósito recibido: <span className="text-amber-900 font-black">Bs {garantiaMontoNum.toFixed(2)}</span>
                      </div>
                    ) : (
                      <div className="text-xs text-blue-800 bg-blue-50 p-2.5 rounded-lg border border-blue-200 font-bold">
                        Objeto/Doc: <span className="text-blue-900 font-black">{garantiaDetalleTxt || 'Documento de Identidad'}</span>
                      </div>
                    )}

                    <label className="flex items-center space-x-2 pt-2 cursor-pointer border-t border-neutral-100">
                      <input
                        type="checkbox"
                        checked={devuelveGarantia}
                        onChange={(e) => setDevuelveGarantia(e.target.checked)}
                        className="w-4 h-4 text-primary focus:ring-primary rounded border-neutral-300 cursor-pointer"
                      />
                      <span className="font-bold text-neutral-800 text-[11px]">
                        {garantiaTipo === 'efectivo'
                          ? `Devolver depósito de garantía (Bs ${garantiaMontoNum.toFixed(2)})`
                          : `Devolver ${garantiaDetalleTxt || 'documento/objeto de garantía'}`
                        }
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {isWaiverRequested && (
              <div className="bg-rose-50 p-4 rounded-2xl border border-rose-200 space-y-2 mt-4">
                <label className="block text-[10px] font-bold text-rose-800 uppercase tracking-wider">
                  Justificación para Exonerar/Ajustar la Multa (Obligatorio)
                </label>
                <textarea
                  value={justificacionMulta}
                  onChange={(e) => setJustificacionMulta(e.target.value)}
                  placeholder="Escriba el motivo detallado de la reducción de la multa..."
                  className="w-full p-2.5 border border-rose-300 rounded-xl font-semibold text-xs bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none h-16 resize-none"
                  required
                />
              </div>
            )}

            {/* ─── RESUMEN Y CONFIRMACIÓN ────────────────────────────────────── */}
            <div className="bg-neutral-900 text-white p-4 rounded-2xl flex items-center justify-between">
              <div>
                <span className="block text-[10px] uppercase font-bold text-neutral-400">Cobro Adicional por Multas</span>
                <span className="text-xl font-black text-emerald-400">
                  Bs {totalMultas.toFixed(2)}
                </span>
                <span className="block text-[10px] text-neutral-400 font-semibold mt-0.5">
                  {devuelveGarantia 
                    ? (garantiaTipo === 'efectivo' ? `Se egresarán Bs ${garantiaMontoNum.toFixed(2)} de caja` : 'Garantía entregada al cliente')
                    : 'La garantía SE RETIENE por daños o retraso'}
                </span>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-xs font-bold py-2 px-4"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirmDevolucion}
                  disabled={submitting || detallesDevolucion.length === 0}
                  className="bg-primary hover:bg-primary-dark text-white font-extrabold py-2.5 px-5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md shadow-primary/20 cursor-pointer"
                >
                  <CheckCircle size={15} />
                  <span>{submitting ? 'Procesando...' : isWaiverRequested ? 'Confirmar con Ajuste' : 'Confirmar Devolución'}</span>
                </Button>
              </div>
            </div>
          </>
        )}

      </div>
    </Modal>
  );
};

export default DevolucionAlquilerModal;
