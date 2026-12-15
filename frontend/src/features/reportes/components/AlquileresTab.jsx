import React, { useState, useMemo, useEffect } from 'react';
import { 
  Calendar, 
  Search, 
  DollarSign, 
  ArrowUpRight, 
  TrendingUp, 
  ChevronDown, 
  ChevronUp, 
  CheckCircle2, 
  AlertTriangle,
  RotateCcw,
  Shirt,
  Clock,
  Phone,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { TableSkeleton, KpiSkeleton } from './SkeletonLoader';
import Pagination from '../../../shared/ui/Pagination';
import EmptyState from '../../../shared/ui/EmptyState';
import Button from '../../../shared/ui/Button';
import useDebounce from '../../../shared/hooks/useDebounce';
import { useReporteAlquileresV2 } from '../_hooks/useReportes';
import { useToast } from '../../../context/ToastContext';
import alquileresService from '../../../services/modules/alquileres.service';
import KpiCard from '../../../shared/ui/KpiCard';

// ── MODAL MARCAR COMO DEVUELTO ─────────────────────────────────────────────
const DevolucionModal = ({ target, onClose, onSuccess, showToast }) => {
  const [condicionDevolucion, setCondicionDevolucion] = useState('');
  const [aplicarMultaDanio, setAplicarMultaDanio] = useState(false);
  const [montoMultaDanio, setMontoMultaDanio] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        condicion_devolucion: condicionDevolucion,
        aplicar_multa_danio: aplicarMultaDanio,
        ...(aplicarMultaDanio && { monto_multa_danio: Number(montoMultaDanio) }),
      };

      await alquileresService.devolver(target.id_alquiler, payload);
      showToast(`Alquiler #${target.id_alquiler} devuelto y prendas liberadas.`, 'success');
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error al procesar la devolución';
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999] bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 border border-neutral-100 animate-fade-in">
        <div className="flex justify-between items-center border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-sm font-black text-neutral-900 uppercase tracking-wider">
              Registrar Devolución de Alquiler
            </h3>
            <p className="text-[11px] text-neutral-400">#ALQ-{target.id_alquiler} • {target.client}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-neutral-400 hover:bg-neutral-100 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold">
          <div>
            <label className="block text-neutral-700 font-bold mb-1">
              Condición de la Prenda al Recibir (Opcional)
            </label>
            <input
              type="text"
              placeholder="Ej. Entregada limpia, sin desperfectos"
              value={condicionDevolucion}
              onChange={(e) => setCondicionDevolucion(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-emerald-500 font-medium"
            />
          </div>

          <div className="p-3.5 bg-amber-50/80 rounded-2xl border border-amber-200 space-y-2">
            <label className="flex items-center space-x-2 cursor-pointer font-extrabold text-amber-900">
              <input
                type="checkbox"
                checked={aplicarMultaDanio}
                onChange={(e) => setAplicarMultaDanio(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded"
              />
              <span>¿Detectó daños o manchas en la prenda?</span>
            </label>

            {aplicarMultaDanio && (
              <div className="pt-2 space-y-1">
                <label className="block text-[11px] font-bold text-amber-800">
                  Monto de Multa por Daño (Bs)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  placeholder="0.00"
                  value={montoMultaDanio}
                  onChange={(e) => setMontoMultaDanio(e.target.value)}
                  className="w-full p-2 bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-500 font-bold text-neutral-900"
                  required={aplicarMultaDanio}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl font-bold hover:bg-neutral-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black shadow-md transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Procesando...</span>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>Confirmar Devolución</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── MODAL APLICAR MULTA ────────────────────────────────────────────────────
const MultaModal = ({ target, onClose, onSuccess, showToast }) => {
  const [tipo, setTipo] = useState('retraso');
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!monto || Number(monto) <= 0) {
      showToast('Por favor ingrese un monto mayor a 0', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        tipo,
        monto: Number(monto),
        motivo,
      };

      await alquileresService.aplicarMulta(target.id_alquiler, payload);
      showToast(`Multa por ${tipo} (Bs ${monto}) aplicada al alquiler #${target.id_alquiler}`, 'success');
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error al aplicar multa';
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999] bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 border border-neutral-100 animate-fade-in">
        <div className="flex justify-between items-center border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-sm font-black text-rose-900 uppercase tracking-wider">
              Aplicar Multa / Recargo
            </h3>
            <p className="text-[11px] text-neutral-400">#ALQ-{target.id_alquiler} • {target.client}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-neutral-400 hover:bg-neutral-100 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold">
          <div>
            <label className="block text-neutral-700 font-bold mb-1">
              Tipo de Multa
            </label>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-rose-500 font-bold"
            >
              <option value="retraso">Multa por Retraso en Devolución</option>
              <option value="danio">Multa por Daño / Desperfecto</option>
            </select>
          </div>

          <div>
            <label className="block text-neutral-700 font-bold mb-1">
              Monto a Recargar (Bs)
            </label>
            <input
              type="number"
              step="1"
              min="0.01"
              placeholder="0.00"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-rose-500 font-black text-rose-600 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-neutral-700 font-bold mb-1">
              Motivo / Observación (Opcional)
            </label>
            <input
              type="text"
              placeholder="Ej. Entrega con 3 días de retraso"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-rose-500 font-medium"
            />
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl font-bold hover:bg-neutral-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black shadow-md transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Aplicando...</span>
              ) : (
                <>
                  <DollarSign size={14} />
                  <span>Aplicar Multa</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const AlquileresTab = ({ apiParams = {}, data: parentData = null, isLoading: parentIsLoading = false, isFetching: parentIsFetching = false, isError: parentIsError = false }) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [devolverTarget, setDevolverTarget] = useState(null);
  const [multaTarget, setMultaTarget] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);

  const [statusFilter, setStatusFilter] = useState('todos');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sortBy, setSortBy] = useState('fecha_alquiler');
  const [sortDir, setSortDir] = useState('desc');
  const [expandedRowId, setExpandedRowId] = useState(null);

  const queryParams = useMemo(() => {
    return {
      ...apiParams,
      ...(debouncedSearch && { buscar: debouncedSearch }),
      ...(statusFilter !== 'todos' && { estado: statusFilter }),
      ...(sortBy && { sort_by: sortBy, sort_dir: sortDir }),
      page: currentPage,
      per_page: pageSize,
    };
  }, [apiParams, debouncedSearch, statusFilter, sortBy, sortDir, currentPage, pageSize]);

  const { data, isLoading, isError } = useReporteAlquileresV2(queryParams);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setCurrentPage(1);
  };

  if (isLoading) {
    return (
      <div className="space-y-4 animate-fade-in font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <KpiSkeleton /><KpiSkeleton /><KpiSkeleton /><KpiSkeleton /><KpiSkeleton />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <KpiSkeleton /><KpiSkeleton />
        </div>
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-rose-100 shadow-sm text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle size={24} />
        </div>
        <h3 className="text-sm font-black text-neutral-900">Error al cargar el reporte de alquileres</h3>
        <p className="text-xs text-neutral-500 max-w-md mx-auto">
          No se pudo sincronizar el reporte con el servidor. Verifica tu conexión a internet o intenta nuevamente.
        </p>
        <Button
          variant="outline"
          onClick={() => queryClient.invalidateQueries({ queryKey: ['reportes', 'v2', 'alquileres'] })}
          className="text-xs font-bold"
        >
          Reintentar
        </Button>
      </div>
    );
  }

  const moneda = data?.moneda ?? 'Bs';
  const formatBsVal = (val) => `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const kpis = data?.kpis ?? null;
  const countActivos    = typeof kpis?.activos === 'number' ? kpis.activos : (kpis?.activos?.valor ?? 0);
  const varActivos      = kpis?.activos?.variacion_pct ?? null;
  const countAtrasados  = typeof kpis?.atrasados === 'number' ? kpis.atrasados : (kpis?.atrasados?.valor ?? 0);
  const countDevueltos  = typeof kpis?.devueltos === 'number' ? kpis.devueltos : (kpis?.devueltos?.valor ?? 0);
  const ingresosAlq     = typeof kpis?.ingresos_alquiler?.valor === 'number' ? kpis.ingresos_alquiler.valor : (typeof kpis?.ingresos_alquiler === 'number' ? kpis.ingresos_alquiler : (kpis?.ingresos?.valor ?? 0));
  const varIngresosAlq  = kpis?.ingresos_alquiler?.variacion_pct ?? kpis?.ingresos?.variacion_pct ?? null;
  const varAnualIngresosAlq = kpis?.ingresos_alquiler?.variacion_anual_pct ?? kpis?.ingresos?.variacion_anual_pct ?? null;
  const ingresosMultas  = typeof kpis?.ingresos_multas === 'number' ? kpis.ingresos_multas : (kpis?.ingresos_multas?.valor ?? (kpis?.multas?.valor ?? 0));
  const varIngresosMultas = kpis?.multas?.variacion_pct ?? kpis?.ingresos_multas?.variacion_pct ?? null;
  const ticketProm      = typeof kpis?.ticket_promedio?.valor === 'number' ? kpis.ticket_promedio.valor : (typeof kpis?.ticket_promedio === 'number' ? kpis.ticket_promedio : 0);
  const varTicketProm   = kpis?.ticket_promedio?.variacion_pct ?? null;

  const curvaTemporal = (data?.curva_temporal ?? []).map(pt => ({
    label: pt.label || pt.fecha || pt.date || 'Día',
    date: pt.label || pt.fecha || pt.date || 'Día',
    monto: pt.monto ?? pt.amount ?? 0,
    contratos: pt.contratos ?? pt.cantidad ?? pt.count ?? 0,
    atrasados: pt.atrasados ?? 0,
    multas: pt.multas ?? 0,
  }));

  const overdueAlertsList = (data?.bloque_atrasados ?? []).map(ov => ({
    id:          ov.id ?? `#ALQ-${ov.id_alquiler}`,
    id_alquiler: ov.id_alquiler,
    client:      ov.cliente ?? ov.client ?? 'Cliente',
    phone:       ov.telefono ?? ov.phone ?? '',
    product:     ov.producto ?? ov.product ?? 'Prenda',
    daysOverdue: ov.daysOverdue ?? ov.dias_atraso ?? 0,
    fineAmount:  ov.fineAmount  ?? ov.multa_estimada ?? 0,
    es_estimada: ov.es_estimada ?? true,
  }));

  const upcomingReturnsList = (data?.proximas_devoluciones ?? []).map(r => ({
    id:          r.codigo_reserva ?? `#ALQ-${r.id_alquiler}`,
    id_alquiler: r.id_alquiler,
    client:      r.cliente ?? r.client ?? 'Cliente',
    phone:       r.telefono ?? r.phone ?? '',
    product:     r.prendas?.[0] ?? r.product ?? 'Prenda de Alquiler',
    date:        r.fecha_devolucion_prevista ? new Date(r.fecha_devolucion_prevista).toLocaleDateString('es-BO') : '-',
    statusBadge: 'Próximo',
    prendas:     r.prendas ?? [],
  }));
  const totalProximas7Dias = data?.total_proximas_7_dias ?? upcomingReturnsList.length;
  const proximasOcultas = Math.max(0, totalProximas7Dias - upcomingReturnsList.length);


  const tablaData = data?.tabla?.data ?? [];
  const tablaMeta = data?.tabla?.meta ?? {
    current_page: 1,
    per_page:     pageSize,
    total:        0,
    last_page:    1,
  };

  const alquileresNormalizados = tablaData.map(a => ({
    id:            a.id ?? `#ALQ-${a.id_alquiler}`,
    id_alquiler:   a.id_alquiler,
    client:        a.cliente ?? a.client ?? 'Cliente',
    phone:         a.telefono ?? a.phone ?? '',
    vendedor:      a.vendedor ?? 'Admin',
    product:       a.items?.[0]?.nombre ?? a.product ?? 'Prenda de Alquiler',
    startDate:     a.fecha_inicio || a.fecha_alquiler
      ? new Date(a.fecha_inicio || a.fecha_alquiler).toLocaleDateString('es-BO')
      : '-',
    expectedDate:  a.fecha_fin_prevista || a.fecha_devolucion_estimada
      ? new Date(a.fecha_fin_prevista || a.fecha_devolucion_estimada).toLocaleDateString('es-BO')
      : '-',
    returnDate:    a.fecha_devolucion_real
      ? new Date(a.fecha_devolucion_real).toLocaleDateString('es-BO')
      : null,
    status:        a.estado ?? 'activo',
    fines:         (Number(a.multa_retraso) || 0) + (Number(a.multa_danio) || 0) || (Number(a.multas) || 0),
    total:         a.total_alquiler ?? a.total ?? 0,
    warranty: {
      type:     a.garantia?.tipo ?? 'efectivo',
      amount:   a.garantia?.monto ?? 0,
      returned: a.garantia?.devuelto ?? false,
    },
    items: a.items ?? [],
  }));


  const filteredAlquileres = alquileresNormalizados;
  const totalPages = tablaMeta.last_page || 1;
  const paginatedAlquileres = alquileresNormalizados;

  const toggleExpandRow = (id) => {
    setExpandedRowId(expandedRowId === id ? null : id);
  };

  return (
    <div className="space-y-4 animate-fade-in font-sans">
      
      {/* ── 1. CARDS KPIS UNIFICADAS CON EL NUEVO DISEÑO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 items-stretch">
        
        {/* Dinero Cobrado por Alquileres */}
        <KpiCard
          title="Ingresos Alquileres"
          value={formatBsVal(ingresosAlq)}
          subtext="Total recaudado en prendas alquiladas"
          period={varAnualIngresosAlq !== null ? "vs. año anterior" : (varIngresosAlq !== null ? "vs. período anterior" : "Período seleccionado")}
          trend={varAnualIngresosAlq !== null ? Number(varAnualIngresosAlq) : (varIngresosAlq !== null ? Number(varIngresosAlq) : null)}
          sparkColor="blue"
          infoTooltip="Total pagado por los clientes al alquilar prendas de gala y trajes."
          icon={DollarSign}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={curvaTemporal.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.monto,
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Alquileres Activos */}
        <KpiCard
          title="En Curso"
          value={`${countActivos} ${countActivos === 1 ? 'prenda' : 'prendas'}`}
          subtext="Contratos vigentes de alquiler"
          period="En tiempo real"
          trend={varActivos !== null ? Number(varActivos) : null}
          sparkColor="emerald"
          infoTooltip="Vestidos y trajes que los clientes tienen actualmente en curso dentro del plazo."
          icon={Shirt}
          iconClassName="bg-emerald-50 text-emerald-600 border border-emerald-100"
          sparkData={curvaTemporal.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.contratos,
          }))}
          formatSparkValue={(val) => `${val} contratos`}
        />

        {/* Alquileres Atrasados */}
        <KpiCard
          title="Atrasados"
          value={`${countAtrasados} ${countAtrasados === 1 ? 'prenda' : 'prendas'}`}
          subtext="Devoluciones fuera de fecha límite"
          period="En tiempo real"
          trend={null}
          trendType={countAtrasados > 0 ? 'negative' : 'positive'}
          sparkColor="rose"
          infoTooltip="Prendas que sobrepasaron la fecha de devolución y están pendientes de entrega."
          icon={countAtrasados > 0 ? AlertTriangle : CheckCircle2}
          iconClassName={countAtrasados > 0 ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'}
          sparkData={curvaTemporal.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.atrasados ?? 0,
          }))}
          formatSparkValue={(val) => `${val} ${val === 1 ? 'atrasada' : 'atrasadas'}`}
        />

        {/* Multas */}
        <KpiCard
          title="Multas"
          value={formatBsVal(ingresosMultas)}
          subtext="Recargos por demoras o daños"
          period="Período seleccionado"
          trend={varIngresosMultas !== null ? Number(varIngresosMultas) : null}
          sparkColor="amber"
          infoTooltip="Dinero extra cobrado por devoluciones fuera de fecha o arreglos por daños."
          icon={RotateCcw}
          iconClassName="bg-amber-50 text-amber-600 border border-amber-100"
          sparkData={curvaTemporal.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.multas ?? 0,
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Promedio Alquiler */}
        <KpiCard
          title="Promedio Alquiler"
          value={formatBsVal(ticketProm)}
          subtext={`${countDevueltos} ${countDevueltos === 1 ? 'devuelto procesado' : 'devueltos procesados'}`}
          period="Período seleccionado"
          trend={varTicketProm !== null ? Number(varTicketProm) : null}
          sparkColor="purple"
          infoTooltip="Monto promedio cobrado por contrato de alquiler de prenda."
          icon={TrendingUp}
          iconClassName="bg-purple-50 text-purple-600 border border-purple-100"
          sparkData={curvaTemporal.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.contratos > 0 ? Number((pt.monto / pt.contratos).toFixed(2)) : (pt.monto > 0 ? pt.monto : ticketProm),
          }))}
          formatSparkValue={formatBsVal}
        />

      </div>

      {/* ── 3. BLOQUES OPERATIVOS: PRÓXIMAS DEVOLUCIONES + ALERTAS MORA ─ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* Timeline: Próximas Devoluciones */}
        <div className="p-5 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-3">
          <div className="flex justify-between items-center border-b border-neutral-100 pb-2.5">
            <div className="flex items-center space-x-2">
              <Clock size={16} className="text-amber-600" />
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider">
                Próximas Devoluciones (7 Días)
              </h3>
            </div>
            <span className="text-[10px] font-extrabold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              Agenda de Retorno
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {upcomingReturnsList.length === 0 ? (
              <p className="text-xs text-neutral-400 text-center py-4">Sin devoluciones programadas en los próximos 7 días.</p>
            ) : upcomingReturnsList.map((ret, idx) => (
              <div key={ret.id ?? idx} className="p-3 bg-neutral-50 rounded-2xl border border-neutral-200/60 flex items-center justify-between text-xs font-semibold gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-[10px] font-black text-neutral-400">{ret.id}</span>
                    <h4 className="font-black text-neutral-900 truncate">{ret.client}</h4>
                  </div>
                  <p className="text-[11px] text-neutral-600 truncate">{ret.product}</p>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  <span className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase border ${ret.badgeColor ?? 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                    {ret.statusBadge ?? 'Próximo'}
                  </span>
                  {ret.phone && (
                    <a
                      href={`tel:${ret.phone}`}
                      className="p-1.5 rounded-xl bg-white border border-neutral-200 text-neutral-600 hover:text-emerald-600 hover:border-emerald-300 transition-colors"
                      title={`Llamar a ${ret.client}`}
                    >
                      <Phone size={13} />
                    </a>
                  )}
                </div>
              </div>
            ))}

            {proximasOcultas > 0 && (
              <div className="pt-1 text-center">
                <span className="inline-flex items-center text-[11px] font-extrabold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                  +{proximasOcultas} más en los próximos 7 días
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Alertas de Alquileres Atrasados */}
        <div className="p-5 rounded-3xl bg-rose-50/30 border border-rose-200/80 shadow-2xs space-y-3">
          <div className="flex justify-between items-center border-b border-rose-200/60 pb-2.5">
            <div className="flex items-center space-x-2">
              <AlertTriangle size={16} className="text-rose-600" />
              <h3 className="text-xs font-black text-rose-900 uppercase tracking-wider">
                Alertas de Alquileres Atrasados
              </h3>
            </div>
            <span className="text-[10px] font-black text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-200">
              {overdueAlertsList.length} casos con mora
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {overdueAlertsList.length === 0 ? (
              <p className="text-xs text-neutral-500 text-center py-4">Excelente: no hay alquileres con mora pendiente.</p>
            ) : overdueAlertsList.map((ov, idx) => (
              <div key={ov.id ?? idx} className="p-3 bg-white rounded-2xl border border-rose-200 shadow-2xs space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono text-[10px] font-black text-neutral-400">{ov.id}</span>
                      <h4 className="font-extrabold text-neutral-900 text-xs">{ov.client}</h4>
                    </div>
                    <p className="text-[11px] text-neutral-600 mt-0.5">{ov.product}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                    {ov.daysOverdue} días mora
                  </span>
                </div>

                <div className="flex flex-col pt-2 border-t border-neutral-100 text-[11px] font-semibold space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-500">
                      {ov.es_estimada ? 'Multa estimada:' : 'Multa aplicada:'}{' '}
                      <strong className="text-rose-600 font-bold">Bs {(ov.fineAmount ?? 0).toFixed(2)}</strong>
                    </span>
                    <div className="flex items-center space-x-1.5">
                      {ov.phone && (
                        <a
                          href={`tel:${ov.phone}`}
                          className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-[10px] font-extrabold transition-all cursor-pointer"
                        >
                          Contactar
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setDevolverTarget({ id_alquiler: ov.id_alquiler, client: ov.client })}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black transition-all cursor-pointer flex items-center space-x-1 shadow-xs"
                      >
                        <RotateCcw size={12} />
                        <span>Devolver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMultaTarget({ id_alquiler: ov.id_alquiler, client: ov.client })}
                        className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-xl text-[10px] font-black transition-all cursor-pointer flex items-center space-x-1"
                      >
                        <DollarSign size={12} />
                        <span>+ Multa</span>
                      </button>
                    </div>
                  </div>
                  {ov.es_estimada && (
                    <p className="text-[10px] text-amber-700 font-medium italic">
                      * Sujeta a confirmación al momento de la devolución
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── 4. TABLA PRINCIPAL: HISTORIAL DE ALQUILERES ─────────────────── */}
      <div className="p-5 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-4">
        
        <div className="flex flex-col space-y-3 border-b border-neutral-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2">
                <Calendar size={16} className="text-emerald-600" />
                <span>Historial General de Alquileres de Prendas</span>
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium">Registro operacional de entregas, devoluciones, garantías y multas acumuladas</p>
            </div>

            <div className="flex items-center space-x-2">
              <div className="relative w-full sm:w-60">
                <Search size={14} className="absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar por ID, cliente, producto..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 bg-neutral-50"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-neutral-400 uppercase mr-1">Estado Alquiler:</span>
              {['todos', 'activo', 'atrasado', 'devuelto'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-xl text-[11px] font-extrabold capitalize transition-all cursor-pointer border ${
                    statusFilter === st
                      ? st === 'atrasado' 
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs' 
                        : 'bg-neutral-900 text-white border-neutral-900 shadow-xs'
                      : 'bg-neutral-100/80 text-neutral-600 border-neutral-200/60 hover:bg-neutral-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2 text-xs font-semibold text-neutral-500">
              <span>Filas:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold focus:outline-none"
              >
                <option value={5}>5 filas</option>
                <option value={10}>10 filas</option>
                <option value={15}>15 filas</option>
                <option value={25}>25 filas</option>
                <option value={50}>50 filas</option>
              </select>

            </div>
          </div>
        </div>

        {filteredAlquileres.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="Sin alquileres encontrados"
            description="No hay registros de alquileres que coincidan con los filtros seleccionados."
            actionLabel="Limpiar filtros"
            onAction={() => {
              setSearchTerm('');
              setStatusFilter('todos');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                  <th
                    onClick={() => handleSort('id_alquiler')}
                    className="py-2.5 px-3 cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center space-x-1">
                      <span>ID Alquiler</span>
                      {sortBy === 'id_alquiler' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th className="py-2.5 px-3">Cliente & Contacto</th>
                  <th className="py-2.5 px-3">Producto Reservado</th>
                  <th
                    onClick={() => handleSort('fecha_alquiler')}
                    className="py-2.5 px-3 cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Fechas Clave</span>
                      {sortBy === 'fecha_alquiler' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th className="py-2.5 px-3 text-center">Estado</th>
                  <th className="py-2.5 px-3 text-right">Multas / Mora</th>
                  <th
                    onClick={() => handleSort('total_alquiler')}
                    className="py-2.5 px-3 text-right cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center justify-end space-x-1">
                      <span>Total Alquiler</span>
                      {sortBy === 'total_alquiler' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th className="py-2.5 px-3 text-center">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {paginatedAlquileres.map((a, rowIdx) => {
                  const rowKey = a.id ?? rowIdx;
                  const isExpanded = expandedRowId === rowKey;
                  const isAtrasado = a.status === 'atrasado';

                  return (
                    <React.Fragment key={rowKey}>
                      <tr 
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`border-b border-neutral-100 transition-colors font-semibold cursor-pointer select-none ${
                          isAtrasado ? 'bg-rose-50/40 hover:bg-rose-100/40' : 'hover:bg-neutral-50/80'
                        }`}
                      >
                        <td className="py-3 px-3 font-mono font-black text-neutral-900">{a.id}</td>
                        <td className="py-3 px-3">
                          <div>
                            <span className="text-neutral-900 font-bold block">{a.client}</span>
                            <span className="text-neutral-400 font-mono text-[10px]">{a.phone}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-neutral-800">{a.product}</span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-[11px] space-y-0.5">
                            <span className="text-neutral-600 block">Out: {a.startDate}</span>
                            <span className={`block font-bold ${isAtrasado ? 'text-rose-600' : 'text-neutral-500'}`}>
                              Est: {a.expectedDate}
                            </span>
                            {a.returnDate && (
                              <span className="text-emerald-600 block">Ret: {a.returnDate}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            isAtrasado
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : a.status === 'devuelto'
                              ? 'bg-neutral-100 text-neutral-800 border-neutral-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          }`}>
                            {a.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {a.fines > 0 ? (
                            <span className="font-black text-rose-600 block">{formatBsVal(a.fines)}</span>
                          ) : (
                            <span className="text-neutral-400 font-normal">{formatBsVal(0)}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-black text-emerald-600 text-sm block">
                            {formatBsVal(a.total)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button 
                            type="button"
                            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors"
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-neutral-50/90 border-b border-neutral-200">
                          <td colSpan={8} className="p-4">
                            <div className="p-4 bg-white rounded-2xl border border-neutral-200/80 shadow-2xs space-y-3 animate-fade-in">
                              
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-neutral-100 pb-2.5 text-xs">
                                <div>
                                  <span className="font-black text-neutral-900">Garantía en Custodia:</span>
                                  <span className="ml-2 font-bold text-neutral-700 capitalize">{a.warranty?.type}</span>
                                  <span className="ml-2 font-black text-emerald-600">{formatBsVal(a.warranty?.amount)}</span>
                                  <span className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold ${
                                    a.warranty?.returned ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {a.warranty?.returned ? 'Devuelta' : 'Retenida'}
                                  </span>
                                </div>
                                <div className="text-neutral-500 font-medium">
                                  Atendido por: <strong>{a.vendedor}</strong>
                                </div>
                              </div>

                              {a.items?.length > 0 && (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead>
                                      <tr className="text-neutral-400 font-bold uppercase tracking-wider text-[10px]">
                                        <th className="py-1 px-2">Prenda</th>
                                        <th className="py-1 px-2">Condición Entrega</th>
                                        <th className="py-1 px-2">Condición Devolución</th>
                                        <th className="py-1 px-2 text-right">Precio Alquiler</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {a.items.map((it, idx) => (
                                        <tr key={idx} className="border-t border-neutral-100 font-semibold">
                                          <td className="py-1.5 px-2 text-neutral-900">{it.nombre}</td>
                                          <td className="py-1.5 px-2 text-neutral-600">{it.condicion_entrega}</td>
                                          <td className="py-1.5 px-2 text-neutral-600">{it.condicion_devolucion}</td>
                                          <td className="py-1.5 px-2 text-right font-black text-neutral-900">{formatBsVal(it.precio_unitario ?? it.precio_alquiler)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                              {/* Acciones Operativas (Devolver & Aplicar Multa) */}
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                                <div className="flex items-center space-x-2">
                                  {a.status !== 'devuelto' && a.status !== 'Devuelto' && a.status !== 'cancelado' && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDevolverTarget({ id_alquiler: a.id_alquiler, client: a.client });
                                      }}
                                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer"
                                    >
                                      <RotateCcw size={14} />
                                      <span>Marcar como Devuelto</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMultaTarget({ id_alquiler: a.id_alquiler, client: a.client });
                                    }}
                                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 cursor-pointer"
                                  >
                                    <DollarSign size={14} />
                                    <span>Aplicar Multa</span>
                                  </button>
                                </div>
                                <span className="text-[10px] text-neutral-400 font-bold">
                                  ID Alquiler: #{a.id_alquiler}
                                </span>
                              </div>

                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={tablaMeta.current_page ?? 1}
          totalPages={totalPages}
          onPageChange={(p) => setCurrentPage(p)}
          totalItems={tablaMeta.total ?? 0}
          pageSize={tablaMeta.per_page ?? 15}
        />
      </div>

      {/* Modales Operativos */}
      <DevolucionModal
        target={devolverTarget}
        onClose={() => setDevolverTarget(null)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['reportes', 'v2', 'alquileres'] })}
        showToast={showToast}
      />
      <MultaModal
        target={multaTarget}
        onClose={() => setMultaTarget(null)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['reportes', 'v2', 'alquileres'] })}
        showToast={showToast}
      />

    </div>
  );
};

export default AlquileresTab;