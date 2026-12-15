import React, { useState, useEffect } from 'react';
import Card from '../../shared/ui/Card';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  User, 
  FileText, 
  DollarSign, 
  AlertCircle, 
  ShieldAlert, 
  Loader2,
  Calendar
} from 'lucide-react';
import aprobacionesService from '../../services/modules/aprobaciones.service';
import ventasService from '../../services/modules/ventas.service';
import alquileresService from '../../services/modules/alquileres.service';
import { useToast } from '../../context/ToastContext';

const AprobacionesPage = () => {
  const { showToast } = useToast();
  const [solicitudes, setSolicitudes] = useState([]);
  const [loading, setLoading] = useState(true);
  const isMounted = React.useRef(true);

  const cargarSolicitudes = async () => {
    setLoading(true);
    try {
      const res = await aprobacionesService.listar();
      if (!isMounted.current) return;
      setSolicitudes(res.data || []);
    } catch (err) {
      if (!isMounted.current) return;
      console.error(err);
      showToast("Error al cargar el historial de revertidos", "error");
    } finally {
      if (isMounted.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    isMounted.current = true;
    cargarSolicitudes();
    return () => {
      isMounted.current = false;
    };
  }, []);

  const formatFecha = (isoStr) => {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleString('es-BO', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return isoStr; }
  };

  return (
    <div className="space-y-4 font-sans select-none animate-fade-in">
      <SectionHeader
        title="Historial de Reversiones y Ajustes"
        subtitle="Registro de auditoría: reversiones de ventas y ajustes de multas aplicados con su justificación."
        icon={ShieldAlert}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Historial Revertidos' }
        ]}
      />

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-neutral-400 bg-white border border-neutral-200/80 rounded-2xl">
          <Loader2 size={24} className="animate-spin mr-2 text-primary" />
          <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 mt-2">Cargando historial...</span>
        </div>
      ) : solicitudes.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-12 text-center text-neutral-400 space-y-3">
          <CheckCircle size={36} className="text-emerald-500 mx-auto" />
          <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wider">Historial vacío</h3>
          <p className="text-[11px] text-neutral-400 font-semibold max-w-sm mx-auto leading-relaxed">
            No se han registrado reversiones ni exoneraciones de multas en la boutique actualmente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {solicitudes.map((req) => (
            <Card 
              key={req.id} 
              className="p-5 border border-neutral-200 shadow-xs bg-white relative overflow-hidden"
            >
              {/* Type Badge background accent */}
              <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-24 h-24 bg-primary/5 rounded-full blur-xl pointer-events-none" />

              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-3 w-full">
                  {/* Header info */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      req.tipo === 'reversion_venta' 
                        ? 'bg-rose-100 text-rose-800 border border-rose-200' 
                        : 'bg-purple-100 text-purple-800 border border-purple-200'
                    }`}>
                      {req.tipo === 'reversion_venta' ? 'REVERSIÓN DE VENTA' : 'AJUSTE DE MULTA'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                      ✓ APLICADO
                    </span>
                    <span className="text-[10px] text-neutral-400 font-semibold flex items-center gap-1">
                      <Calendar size={11} />
                      {formatFecha(req.fecha)}
                    </span>
                  </div>

                  {/* Solicitante */}
                  <div className="flex items-center gap-2 text-xs text-neutral-600">
                    <User size={13} className="text-neutral-400" />
                    <span>Realizado por: <strong className="text-neutral-800 font-bold">{req.solicitante}</strong></span>
                  </div>

                  {/* Motivo */}
                  <div className="bg-neutral-50 border border-neutral-200/80 p-3 rounded-xl max-w-full">
                    <p className="text-[11px] text-neutral-400 font-bold uppercase tracking-wider">Justificación del Operador:</p>
                    <p className="text-xs text-neutral-700 font-semibold mt-0.5 leading-relaxed">"{req.motivo}"</p>
                  </div>

                  {/* Transaction info */}
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-neutral-600 pt-1">
                    {req.tipo === 'reversion_venta' && (
                      <>
                        <div>
                          Venta ID: <strong className="text-neutral-800 font-black">#{String(req.datos_adicionales?.numero_boleta || req.datos_adicionales?.id_venta || req.id || '').padStart(6, '0')}</strong>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <DollarSign size={13} className="text-neutral-400" />
                          Monto Revertido: <strong className="text-rose-600 font-black">Bs {Number(req.monto_original || 0).toFixed(2)}</strong>
                        </div>
                      </>
                    )}

                    {req.tipo === 'ajuste_multa' && (
                      <>
                        <div>
                          Alquiler ID: <strong className="text-neutral-800 font-black">#{req.datos_adicionales?.id_alquiler || req.id}</strong>
                        </div>
                        <div>
                          Cliente: <strong className="text-neutral-800">{req.datos_adicionales?.cliente || 'Cliente General'}</strong>
                        </div>
                        <div className="flex items-center gap-0.5">
                          Multa Original: <strong className="text-neutral-500 font-bold line-through">Bs {Number(req.monto_original || 0).toFixed(2)}</strong>
                        </div>
                        <div className="flex items-center gap-0.5">
                          Multa Cobrada: <strong className="text-emerald-600 font-black">Bs {Number(req.monto_solicitado || 0).toFixed(2)}</strong>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-400 shrink-0 self-center">
                  <span>Procesado el {formatFecha(req.fecha_resolucion || req.fecha)}</span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AprobacionesPage;
