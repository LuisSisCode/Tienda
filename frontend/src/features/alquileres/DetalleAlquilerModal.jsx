import React, { useState, useEffect } from 'react';
import Modal from '../../shared/ui/Modal';
import BoletaModal from '../../shared/ui/BoletaModal';
import Button from '../../shared/ui/Button';
import DressPlaceholder from '../../shared/components/ui/DressPlaceholder';
import alquileresService from '../../services/modules/alquileres.service';
import { 
  User, 
  ShieldCheck, 
  DollarSign, 
  Shirt, 
  Clock, 
  AlertTriangle, 
  Printer 
} from 'lucide-react';

const DetalleAlquilerModal = ({ isOpen, onClose, alquilerId }) => {
  const [alquiler, setAlquiler] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [imageErrors, setImageErrors] = useState({});
  const [showBoleta, setShowBoleta] = useState(false);

  useEffect(() => {
    if (alquilerId && isOpen) {
      setLoading(true);
      setError(null);

      alquileresService.obtener(alquilerId)
        .then(res => {
          const data = res.data?.data || res.data;
          setAlquiler(data);
        })
        .catch(err => {
          console.error("Error al cargar detalle del alquiler:", err);
          setError("No se pudo recuperar la información detallada del contrato.");
        })
        .finally(() => setLoading(false));
    } else {
      setAlquiler(null);
    }
  }, [alquilerId, isOpen]);

  if (!alquilerId) return null;

  const handleImprimirBoleta = () => {
    setShowBoleta(true);
  };

  // Status and delay math
  const fechaInicioObj = alquiler?.fecha_alquiler ? new Date(alquiler.fecha_alquiler) : null;
  const fechaEstimadaObj = alquiler?.fecha_devolucion_estimada ? new Date(alquiler.fecha_devolucion_estimada) : null;
  const fechaRealObj = alquiler?.fecha_devolucion_real ? new Date(alquiler.fecha_devolucion_real) : null;

  const isDevuelto = alquiler?.estado === 'devuelto';
  const estaAtrasado = alquiler?.estado === 'atrasado' || 
    (alquiler?.estado === 'activo' && fechaEstimadaObj && fechaEstimadaObj < new Date());

  // Calculate days of delay if returned or overdue
  let diasAtraso = 0;
  if (fechaEstimadaObj) {
    const endTarget = fechaRealObj || new Date();
    const diffMs = endTarget.getTime() - fechaEstimadaObj.getTime();
    if (diffMs > 0) {
      diasAtraso = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    }
  }

  const multasTotal = (parseFloat(alquiler?.multa_retraso) || 0) + (parseFloat(alquiler?.multa_danio) || 0);
  const totalGeneralCobrado = (parseFloat(alquiler?.total_alquiler) || 0) + multasTotal;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Detalle Completo - Contrato de Alquiler #${alquilerId}`}
        size="4xl"
      >
      <div className="space-y-6 font-sans text-xs select-none">
        
        {loading ? (
          <div className="p-12 text-center text-neutral-500 font-bold space-y-2">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p>Cargando expediente del contrato...</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-600 font-bold text-center space-y-2">
            <AlertTriangle size={24} className="mx-auto text-red-500" />
            <p>{error}</p>
          </div>
        ) : alquiler ? (
          <>
            {/* ─── HEADER & BADGE DE ESTADO ─────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-neutral-900 text-white rounded-2xl shadow-md">
              <div>
                <span className="text-[10px] font-mono font-bold text-neutral-400 uppercase">Contrato #{alquiler.id}</span>
                <h3 className="text-base font-extrabold text-white">
                  Cliente: {alquiler.cliente?.nombre || 'Cliente General'}
                </h3>
                <p className="text-[10px] text-neutral-400 mt-0.5">
                  Registrado por: <strong>{alquiler.usuario?.nombre || 'Operador'}</strong>
                </p>
              </div>

              <div className="flex items-center space-x-3">
                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  isDevuelto 
                    ? 'bg-neutral-700 text-neutral-200' 
                    : estaAtrasado 
                      ? 'bg-red-600 text-white animate-pulse' 
                      : 'bg-emerald-600 text-white'
                }`}>
                  {isDevuelto ? 'Devuelto / Finalizado' : estaAtrasado ? 'Atrasado' : 'Activo'}
                </span>

                <Button
                  onClick={handleImprimirBoleta}
                  className="bg-white/10 hover:bg-white/20 text-white font-bold text-xs py-1.5 px-3 rounded-xl flex items-center space-x-1 border border-white/20 cursor-pointer"
                >
                  <Printer size={14} />
                  <span>Boleta</span>
                </Button>
              </div>
            </div>

            {/* ─── TIMELINE VISUAL DE VIDA DEL CONTRATO ────────────────────── */}
            <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-200">
              <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5 mb-3">
                <Clock size={14} className="text-primary" />
                <span>Línea de Tiempo del Contrato</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 relative">
                {/* Evento 1: Registro */}
                <div className="p-3 bg-white rounded-xl border border-neutral-200 flex items-start space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                    1
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase">Inicio / Salida</span>
                    <div className="font-extrabold text-neutral-800">
                      {fechaInicioObj ? fechaInicioObj.toLocaleDateString('es-ES') : 'N/A'}
                    </div>
                    <span className="text-[9px] text-neutral-500 font-medium">Prendas entregadas</span>
                  </div>
                </div>

                {/* Evento 2: Devolución Estimada */}
                <div className={`p-3 bg-white rounded-xl border flex items-start space-x-3 ${
                  estaAtrasado && !isDevuelto ? 'border-red-300 bg-red-50/30' : 'border-neutral-200'
                }`}>
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                    estaAtrasado && !isDevuelto ? 'bg-red-100 text-red-600' : 'bg-amber-50 text-amber-600'
                  }`}>
                    2
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase">Devolución Prevista</span>
                    <div className={`font-extrabold ${estaAtrasado && !isDevuelto ? 'text-red-600' : 'text-neutral-800'}`}>
                      {fechaEstimadaObj ? fechaEstimadaObj.toLocaleDateString('es-ES') : 'N/A'}
                    </div>
                    {diasAtraso > 0 && (
                      <span className="text-[9px] text-red-600 font-bold block">
                        {diasAtraso} día(s) de retraso
                      </span>
                    )}
                  </div>
                </div>

                {/* Evento 3: Devolución Real */}
                <div className={`p-3 bg-white rounded-xl border flex items-start space-x-3 ${
                  isDevuelto ? 'border-emerald-300 bg-emerald-50/30' : 'border-neutral-200 opacity-60'
                }`}>
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                    isDevuelto ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-400'
                  }`}>
                    3
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase">Retorno a Tienda</span>
                    <div className="font-extrabold text-neutral-800">
                      {fechaRealObj ? fechaRealObj.toLocaleDateString('es-ES') : 'Pendiente'}
                    </div>
                    <span className="text-[9px] text-neutral-500 font-medium">
                      {isDevuelto ? 'Prendas disponibles' : 'En poder del cliente'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ─── SECCIÓN A: DATOS DE CLIENTE Y CONTRATO ──────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-neutral-50 p-4 rounded-2xl border border-neutral-200">
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5 border-b pb-1.5">
                  <User size={14} className="text-primary" />
                  <span>Información del Cliente</span>
                </h4>
                <div className="text-xs space-y-1 text-neutral-700">
                  <div>Nombre: <strong className="text-neutral-900">{alquiler.cliente?.nombre || 'General'}</strong></div>
                  <div>C.I. / Documento: <strong>{alquiler.cliente?.cedula_i || 'Sin C.I.'}</strong></div>
                  <div>Teléfono: <strong>{alquiler.cliente?.telefono || 'Sin teléfono'}</strong></div>
                  {alquiler.cliente?.direccion && (
                    <div>Dirección: <span>{alquiler.cliente.direccion}</span></div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5 border-b pb-1.5">
                  <ShieldCheck size={14} className="text-primary" />
                  <span>Garantía en Custodia</span>
                </h4>
                <div className="text-xs space-y-1 text-neutral-700">
                  <div>Tipo: <strong className="uppercase">{alquiler.garantia?.tipo || 'Efectivo'}</strong></div>
                  {alquiler.garantia?.monto !== undefined && (
                    <div>Monto en Depósito: <strong>Bs {parseFloat(alquiler.garantia.monto || 0).toFixed(2)}</strong></div>
                  )}
                  {alquiler.garantia?.detalle && (
                    <div className="p-2 bg-white rounded-lg border border-neutral-200 text-[11px] font-medium text-neutral-700 mt-1">
                      "{alquiler.garantia.detalle}"
                    </div>
                  )}
                  <div className="pt-1">
                    Estado Garantía: {alquiler.garantia?.devuelto ? (
                      <span className="text-emerald-700 font-extrabold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        ✓ Devuelta al cliente
                      </span>
                    ) : isDevuelto ? (
                      <span className="text-red-700 font-extrabold bg-red-50 px-2 py-0.5 rounded border border-red-200">
                        ✕ Retenida por la tienda
                      </span>
                    ) : (
                      <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        En custodia activa
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ─── SECCIÓN B: PRENDAS ALQUILADAS ───────────────────────────── */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5">
                <Shirt size={15} className="text-primary" />
                <span>Prendas Comprendidas en el Contrato ({alquiler.detalles?.length || 0})</span>
              </h4>

              <div className="border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-neutral-100 text-neutral-600 font-bold text-[10px] uppercase border-b">
                    <tr>
                      <th className="p-3">Imagen / Prenda</th>
                      <th className="p-3">Talla / Color</th>
                      <th className="p-3">Condición de Entrega</th>
                      <th className="p-3">Condición de Devolución</th>
                      <th className="p-3 text-right">Precio Alquiler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-neutral-800">
                    {(alquiler.detalles || []).map(d => {
                      const imgUrl = d.pieza?.imagen_url || d.imagen_url;
                      const hasError = imageErrors[d.id];
                      return (
                        <tr key={d.id} className="hover:bg-neutral-50">
                          <td className="p-3 flex items-center space-x-3">
                            <div className="w-12 h-14 bg-[#F3F4F6] rounded-lg overflow-hidden border border-neutral-200 shrink-0 flex items-center justify-center relative p-0.5">
                              {imgUrl && !hasError ? (
                                <img 
                                  src={imgUrl} 
                                  alt={d.pieza?.producto?.nombre || 'Prenda'} 
                                  className="w-full h-full object-contain"
                                  onError={() => setImageErrors(prev => ({ ...prev, [d.id]: true }))}
                                />
                              ) : (
                                <DressPlaceholder iconSize={20} showLabel={false} className="w-full h-full" />
                              )}
                            </div>
                            <div>
                              <div className="font-extrabold text-neutral-900">
                                {d.pieza?.producto?.nombre || d.pieza?.producto?.nombre_p || (d.pieza?.codigo_barra ? `Prenda (${d.pieza.codigo_barra})` : 'Prenda')}
                              </div>
                              <div className="text-[10px] font-mono text-neutral-500 font-bold">Código: {d.pieza?.codigo_barra}</div>
                            </div>
                          </td>
                          <td className="p-3 font-semibold text-neutral-600">
                            {d.pieza?.talla || 'Única'} • {d.pieza?.color || 'Varios'}
                          </td>
                          <td className="p-3">
                            <span className="p-1.5 bg-neutral-100 rounded-lg border text-[10px] block font-medium">
                              {d.condicion_entrega || 'Excelente'}
                            </span>
                          </td>
                          <td className="p-3">
                            {d.condicion_devolucion ? (
                              <span className="p-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[10px] block font-bold">
                                {d.condicion_devolucion}
                              </span>
                            ) : (
                              <span className="text-neutral-400 italic text-[10px]">Pendiente de retorno</span>
                            )}
                          </td>
                          <td className="p-3 text-right font-extrabold text-neutral-900">
                            Bs {parseFloat(d.precio_alquiler || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ─── SECCIÓN C & D: COBROS, MULTAS Y RESUMEN FINANCIERO ──────── */}
            <div className="bg-neutral-900 text-white p-5 rounded-2xl space-y-4 shadow-lg">
              <h4 className="font-extrabold text-white text-xs flex items-center space-x-1.5 border-b border-neutral-800 pb-2">
                <DollarSign size={15} className="text-emerald-400" />
                <span>Historial Financiero y Balance de Cobros</span>
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Alquiler Inicial</span>
                  <span className="text-base font-black text-white">Bs {parseFloat(alquiler.total_alquiler || 0).toFixed(2)}</span>
                  <span className="block text-[9px] text-neutral-400">Vía: {typeof alquiler.metodo_pago === 'object' ? alquiler.metodo_pago?.nombre : (alquiler.metodo_pago || 'Efectivo')}</span>
                </div>

                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Multa Retraso</span>
                  <span className={`text-base font-black ${alquiler.multa_retraso > 0 ? 'text-red-400' : 'text-neutral-400'}`}>
                    Bs {parseFloat(alquiler.multa_retraso || 0).toFixed(2)}
                  </span>
                  {diasAtraso > 0 && <span className="block text-[9px] text-red-300">({diasAtraso} días retraso)</span>}
                </div>

                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Multa Daños / Manchas</span>
                  <span className={`text-base font-black ${alquiler.multa_danio > 0 ? 'text-red-400' : 'text-neutral-400'}`}>
                    Bs {parseFloat(alquiler.multa_danio || 0).toFixed(2)}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Total General Ingresado</span>
                  <span className="text-lg font-black text-emerald-400">Bs {totalGeneralCobrado.toFixed(2)}</span>
                </div>
              </div>

              {alquiler.monto_recibido && (
                <div className="p-3 bg-neutral-800 rounded-xl text-center text-xs text-neutral-300 font-semibold flex justify-around">
                  <span>Monto recibido en caja al iniciar: <strong>Bs {parseFloat(alquiler.monto_recibido).toFixed(2)}</strong></span>
                  <span>Cambio entregado: <strong>Bs {parseFloat(alquiler.cambio || 0).toFixed(2)}</strong></span>
                </div>
              )}
            </div>

          </>
        ) : null}

      </div>
    </Modal>

      {showBoleta && (
        <BoletaModal
          isOpen={showBoleta}
          url={alquileresService.obtenerBoletaUrl(alquilerId)}
          onClose={() => setShowBoleta(false)}
          title="Boleta de Alquiler"
        />
      )}
    </>
  );
};

export default DetalleAlquilerModal;
