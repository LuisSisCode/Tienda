import React, { useState, useMemo, useEffect } from 'react';
import { 
  ShoppingCart, 
  Search, 
  FileSpreadsheet, 
  CreditCard, 
  DollarSign, 
  Receipt, 
  ArrowUpRight, 
  TrendingUp, 
  Award, 
  Users, 
  ChevronDown, 
  ChevronUp, 
  CheckCircle2, 
  XCircle, 
  FileText, 
  Percent, 
  Store,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PieChart as PieChartIcon,
  Info
} from 'lucide-react';
// Mocks eliminados
import { TableSkeleton, KpiSkeleton, ChartSkeleton } from './SkeletonLoader';
import Pagination from '../../../shared/ui/Pagination';
import EmptyState from '../../../shared/ui/EmptyState';
import Button from '../../../shared/ui/Button';
import useDebounce from '../../../shared/hooks/useDebounce';
import { useReporteVentasV2 } from '../_hooks/useReportes';
import MiniSparkline from '../../../shared/ui/MiniSparkline';
import VentasPorCategoriaCard from './VentasPorCategoriaCard';
import EvolucionVentasBarChart from './EvolucionVentasBarChart';
import KpiCard from '../../../shared/ui/KpiCard';

// ── Helper: badge de variación porcentual ─────────────────────────────────────
// Devuelve null (sin badge) cuando variacion_pct es null — evita NaN/undefined%.
const VariacionBadge = ({ pct, positiveColorClass = 'text-emerald-700 bg-emerald-50 border-emerald-200', negativeColorClass = 'text-rose-700 bg-rose-50 border-rose-200' }) => {
  if (pct === null || pct === undefined) return null;
  const val = Number(pct);
  const isPos = val >= 0;
  return (
    <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border ${isPos ? positiveColorClass : negativeColorClass}`}>
      {isPos ? '↑ +' : '↓ '}{Math.abs(val)}%
    </span>
  );
};

// ── Componente de Donut Simple ────────────────────────────────────────────────
const SimpleDonutCard = ({ title, icon: Icon, iconColor = "text-neutral-500", items = [], totalLabel = "Total", totalValue = "" }) => {
  const size = 210;
  const strokeWidth = 24;
  const radius = 75;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPercent = 0;
  const isEmpty = items.length === 0;

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-4 flex flex-col justify-between h-full font-sans">
      <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
        <h4 className="text-xs sm:text-sm font-black text-neutral-800 flex items-center space-x-2 truncate">
          <Icon size={16} className={iconColor} />
          <span className="truncate">{title}</span>
        </h4>
        <span className="text-[10px] sm:text-xs font-bold text-neutral-400">100%</span>
      </div>

      <div className="relative flex items-center justify-center py-2 shrink-0 w-52 h-52 sm:w-56 sm:h-56 mx-auto">
        <svg width="100%" height="100%" viewBox="0 0 210 210" className="transform -rotate-90 filter drop-shadow-xs">
          <circle cx="105" cy="105" r={radius} fill="transparent" stroke="#f1f5f9" strokeWidth={strokeWidth} />
          {!isEmpty && items.map((item, idx) => {
            const pct = item.percent ?? 0;
            const strokeDasharray = `${(pct / 100) * circumference} ${circumference}`;
            const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
            accumulatedPercent += pct;
            return (
              <circle
                key={idx}
                cx="105"
                cy="105"
                r={radius}
                fill="transparent"
                stroke={item.color}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-200"
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-3">
          {isEmpty ? (
            <span className="text-[10px] font-bold text-neutral-400 max-w-[100px] leading-tight">Sin datos registrados</span>
          ) : (
            <>
              <span className="text-[9px] sm:text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">{totalLabel}</span>
              <span className="text-xs sm:text-sm font-black text-neutral-900 block mt-1 leading-tight max-w-[125px] sm:max-w-[135px] text-center">{totalValue}</span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-3 border-t border-neutral-100 min-h-[50px]">
        {isEmpty ? (
           <div className="col-span-2 text-center text-[11px] text-neutral-400 font-medium py-2">
             No hay información para mostrar en este período.
           </div>
        ) : items.map((item, idx) => (
          <div key={idx} className="p-2 rounded-xl bg-neutral-50/70 border border-neutral-100 text-center">
            <span className="text-[10px] sm:text-xs font-bold text-neutral-500 block truncate" title={item.name}>{item.shortName || item.name}</span>
            <div className="flex items-center justify-center space-x-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: item.color }} />
              <span className="text-xs sm:text-sm font-black text-neutral-900 font-mono">{item.percent}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ── Colores para categorías (por posición en el array) ────────────────────────
const CAT_COLORS = ['#ec4899', '#4f46e5', '#d97706', '#e11d48', '#0d9488', '#06b6d4'];

const VentasTab = ({ apiParams = {}, data: parentData = null, isLoading: parentIsLoading = false, isFetching: parentIsFetching = false, isError: parentIsError = false }) => {
  // Table Controls State
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);

  const [statusFilter, setStatusFilter] = useState('todos');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sortBy, setSortBy] = useState('fecha_hora');
  const [sortDir, setSortDir] = useState('desc');
  const [expandedRowId, setExpandedRowId] = useState(null);

  // Time Chart State
  const [metricMode, setMetricMode] = useState('amount');
  const [hoveredDataPoint, setHoveredDataPoint] = useState(null);

  // Combine parent apiParams with local interactive table controls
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

  // Query API
  const { data, isLoading, isFetching, isError } = useReporteVentasV2(queryParams);

  // Reset page to 1 on filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, sortBy, sortDir, pageSize]);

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
      <div className="space-y-4 animate-fade-in">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiSkeleton /><KpiSkeleton /><KpiSkeleton />
        </div>
        <ChartSkeleton />
        <TableSkeleton rows={8} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-2xl">
        Error al cargar los datos de ventas. Por favor intente nuevamente.
      </div>
    );
  }

  const isFallback = !data || isError;

  if (isFallback) {
    return (
      <div className="p-4 bg-white rounded-3xl border border-neutral-200">
        <EmptyState
          icon={ShoppingCart}
          title="Sin datos registrados"
          description="No hay registros en el período seleccionado."
        />
      </div>
    );
  }

  const moneda = data?.moneda ?? 'Bs';
  const formatBsVal = (val) => `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // KPIs
  const kpis = data?.kpis ?? null;
  const totalVentasValor = kpis?.total_ventas?.valor ?? 0;
  const totalVentasCount = kpis?.total_ventas?.count ?? 0;
  const totalVentasPct   = kpis?.total_ventas?.variacion_pct ?? null;
  const totalVentasYoYPct = kpis?.total_ventas?.variacion_anual_pct ?? null;
  
  const ticketPromedioValor = kpis?.ticket_promedio?.valor ?? 0;
  const ticketPromedioPct   = kpis?.ticket_promedio?.variacion_pct ?? null;
  const ticketPromedioYoYPct = kpis?.ticket_promedio?.variacion_anual_pct ?? null;

  // Donuts — API
  const apiDonuts = data?.donuts;

  const estadoVentasItems = (apiDonuts?.estado_ventas ?? []).map((item) => ({
    ...item,
    name:      item.nombre ?? item.name,
    shortName: item.nombre ?? item.name,
    color:     item.estado === 'completada' ? '#10b981' // emerald-500
             : item.estado === 'anulada'    ? '#ef4444' // red-500
             : item.estado === 'pendiente'  ? '#f59e0b' // amber-500
             : '#64748b' // slate-500 fallback
  }));

  const ventasCategoriaItems = (apiDonuts?.ventas_por_categoria ?? []).map((item, i) => ({
    ...item,
    name:      item.nombre ?? item.name ?? item.categoria,
    amount:    item.monto  ?? item.amount ?? 0,
    shortName: (item.nombre ?? item.name ?? item.categoria ?? '').split(' ')[0],
    color:     CAT_COLORS[i % CAT_COLORS.length],
  }));

  // Granularidad
  const granularidad = data?.granularidad ?? 'dia';

  // Curva temporal (API)
  const timeCurveData = (data?.curva_temporal ?? []).map(pt => ({
    label:          pt.label,
    amount:         pt.monto  ?? 0,
    amountAnterior: pt.monto_anterior ?? null,
    tx:             pt.ventas ?? 0,
    txAnterior:     pt.ventas_anterior ?? null,
  }));

  const granularidadLabel = {
    hora:   'Flujo de ventas por hora del día',
    dia:    'Evolución de ventas por día',
    semana: 'Evolución de ventas por semana',
    mes:    'Evolución de ventas por mes',
  }[granularidad] ?? 'Evolución de ventas';

  // Ranking vendedores
  const rankingVendedores = (data?.ranking_vendedores ?? []).map(v => ({
    id:           v.id_usuario ?? v.id,
    name:         v.nombre    ?? v.name,
    role:         v.role      ?? 'Vendedor/a',
    salesCount:   v.ventas_count ?? v.salesCount ?? 0,
    revenue:      v.monto        ?? v.revenue ?? 0,
    percentage:   v.percent      ?? v.percentage ?? 0,
  }));
  const totalVendedores = data?.total_vendedores ?? rankingVendedores.length;

  // Tabla
  const tablaData = data?.tabla?.data ?? [];
  const tablaMeta = data?.tabla?.meta ?? {
    current_page: 1,
    per_page:     pageSize,
    total:        tablaData.length,
    last_page:    1,
  };

  const ventasNormalizadas = tablaData.map(v => ({
    id:            v.id_venta    ?? v.id,
    numeroBoleta:  v.numero_boleta ?? v.id,
    fecha:         v.fecha_hora
      ? new Date(v.fecha_hora).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
      : v.date,
    status:        v.estado === 'completada' ? 'Emitido'
                 : v.estado === 'anulada'    ? 'Anulado'
                 : v.estado === 'devuelta'   ? 'Devuelto'
                 : v.status ?? v.estado ?? 'Emitido',
    total:         v.total ?? 0,
    descuento:     v.descuento ?? v.discountAmount ?? 0,
    paymentMethod: v.metodo_pago ?? v.paymentMethod ?? '-',
    seller:        v.vendedor   ?? v.seller ?? '-',
    items: (v.items ?? []).map(i => ({
      name:     i.nombre   ?? i.name    ?? '-',
      qty:      i.cantidad ?? i.qty     ?? 1,
      price:    i.precio_unitario ?? i.price    ?? 0,
      subtotal: i.subtotal ?? i.subtotal ?? 0,
    })),
    voucherType: v.tipo_comprobante ?? v.voucherType ?? 'Boleta',
    cashier:     v.vendedor ?? v.cashier ?? '-',
    discount:    v.descuento > 0 ? `${v.descuento}%` : v.discount,
    discountAmount: v.descuento ?? v.discountAmount ?? 0,
  }));

  const filteredVentas = ventasNormalizadas; // API ya filtra
  const totalPages = tablaMeta.last_page;
  const paginatedVentas = filteredVentas;

  const toggleExpandRow = (id) => {
    setExpandedRowId(expandedRowId === id ? null : id);
  };

  return (
    <div className="space-y-4 animate-fade-in font-sans">
      
      {/* ── 1. TARJETAS KPI UNIFICADAS CON EL NUEVO DISEÑO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">

        {/* Total Vendido en Dinero */}
        <KpiCard
          title="Total Vendido"
          value={formatBsVal(totalVentasValor)}
          subtext="Ingresos netos por ventas directas de ropa"
          period={totalVentasYoYPct !== null ? `${totalVentasYoYPct >= 0 ? '+' : ''}${totalVentasYoYPct}% vs año ant.` : 'Período seleccionado'}
          trend={totalVentasPct !== null ? Number(totalVentasPct) : null}
          sparkColor="emerald"
          infoTooltip="Monto total ingresado en la caja de la tienda por ventas completadas."
          icon={DollarSign}
          iconClassName="bg-emerald-50 text-emerald-600 border border-emerald-100"
          sparkData={timeCurveData.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.amount,
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Ventas Realizadas */}
        <KpiCard
          title="Ventas Realizadas"
          value={`${totalVentasCount} Compras`}
          subtext="Transacciones completadas en mostrador"
          period="Período seleccionado"
          trend={totalVentasPct !== null ? Number(totalVentasPct) : null}
          sparkColor="blue"
          infoTooltip="Cantidad total de ventas procesadas en la tienda (excluye anuladas)."
          icon={ShoppingCart}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={timeCurveData.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.tx,
          }))}
          formatSparkValue={(val) => `${val} ventas`}
        />

        {/* Promedio por Cliente */}
        <KpiCard
          title="Promedio por Cliente"
          value={formatBsVal(ticketPromedioValor)}
          subtext="Valor promedio por boleta o ticket"
          period={ticketPromedioYoYPct !== null ? `${ticketPromedioYoYPct >= 0 ? '+' : ''}${ticketPromedioYoYPct}% vs año ant.` : 'Período seleccionado'}
          trend={ticketPromedioPct !== null ? Number(ticketPromedioPct) : null}
          sparkColor="purple"
          infoTooltip="Monto promedio cobrado a cada cliente en cada compra realizada."
          icon={Receipt}
          iconClassName="bg-purple-50 text-purple-600 border border-purple-100"
          sparkData={timeCurveData.map(pt => ({
            date: pt.label,
            label: pt.label,
            value: pt.tx > 0 ? Number((pt.amount / pt.tx).toFixed(2)) : (pt.amount > 0 ? pt.amount : ticketPromedioValor),
          }))}
          formatSparkValue={formatBsVal}
        />

      </div>

      {/* ── 2. GRÁFICOS DE COMPOSICIÓN ─── */}
      <div className="p-5 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-4">
        <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2">
              <PieChartIcon size={16} className="text-purple-600" />
              <span>Distribución y Composición Analítica de Ventas</span>
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <SimpleDonutCard
            title="Estado de Transacciones"
            icon={CheckCircle2}
            iconColor="text-emerald-500"
            totalLabel="Transacciones"
            totalValue={`${estadoVentasItems.reduce((acc, i) => acc + (i.count || 0), 0)} ${estadoVentasItems.reduce((acc, i) => acc + (i.count || 0), 0) === 1 ? 'venta' : 'ventas'}`}
            items={estadoVentasItems}
          />
          <VentasPorCategoriaCard
            items={ventasCategoriaItems}
            title="Ventas por Categoría"
            moneda={moneda}
          />
        </div>
      </div>

      {/* ── 3. EVOLUCIÓN TEMPORAL DE VENTAS + RANKING VENDEDORES ───────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Gráfico de Barras Verticales: Evolución de Ventas por Día (2/3 width) */}
        <EvolucionVentasBarChart
          data={timeCurveData}
          granularidadLabel={granularidadLabel}
          moneda={moneda}
          className="lg:col-span-2"
        />

        {/* Ranking Top Vendedores (1/3 width) */}
        <div className="p-5 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-3">
          <div className="flex justify-between items-center border-b border-neutral-100 pb-3">
            <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-1.5">
              <Users size={16} className="text-blue-600" />
              <span>Ranking Cajeros / Vendedores</span>
            </h3>
            <span className="text-[10px] font-bold text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded-md">
              Top {rankingVendedores.length} de {totalVendedores} vendedor{totalVendedores === 1 ? '' : 'es'}
            </span>
          </div>

          <div className="space-y-3 pt-1">
            {rankingVendedores.length === 0 ? (
              <p className="text-xs text-neutral-400 text-center py-4">Sin datos de vendedores en el período.</p>
            ) : rankingVendedores.map((seller, idx) => (
              <div key={seller.id ?? idx} className="p-3 rounded-2xl bg-neutral-50/90 border border-neutral-100 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-neutral-800 truncate">{seller.name}</h4>
                      <p className="text-[10px] text-neutral-400 font-medium">{seller.role}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-black text-emerald-600 block">Bs {(seller.revenue ?? 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    <span className="text-[10px] text-neutral-500 font-bold">{seller.salesCount} ventas</span>
                  </div>
                </div>
                <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${seller.percentage ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── 4. TABLA INTERACTIVA CON FILTROS CHIPS Y EXPANSION ──────────── */}
      <div className="p-5 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-4">
        
        {/* Header Bar + Chips Filters */}
        <div className="flex flex-col space-y-3 border-b border-neutral-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2">
                <ShoppingCart size={16} className="text-emerald-600" />
                <span>Registro Detallado de Transacciones de Venta</span>
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium">Monitoreo transaccional en tiempo real, descuentos aplicados y detalle por comprobante</p>
            </div>

            <div className="flex items-center space-x-2">
              <div className="relative w-full sm:w-60">
                <Search size={14} className="absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar por ID, vendedor o item..."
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

          {/* Quick Filter Chips (Estado) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-neutral-400 uppercase mr-1">Estado:</span>
              {[
                { label: 'Todos', value: 'todos' },
                { label: 'Completados', value: 'completada' },
                { label: 'Anulados', value: 'anulada' },
                { label: 'Devueltos', value: 'devuelta' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-xl text-[11px] font-extrabold capitalize transition-all cursor-pointer border ${
                    statusFilter === opt.value
                      ? opt.value === 'anulada' 
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs' 
                        : 'bg-neutral-900 text-white border-neutral-900 shadow-xs'
                      : 'bg-neutral-100/80 text-neutral-600 border-neutral-200/60 hover:bg-neutral-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Page Size Selector */}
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


        {/* Table / Empty State */}
        {filteredVentas.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Sin transacciones encontradas"
            description={`No hay registros de venta que coincidan con los filtros seleccionados.`}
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
                    onClick={() => handleSort('id_venta')}
                    className="py-2.5 px-3 cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center space-x-1">
                      <span>ID Venta</span>
                      {sortBy === 'id_venta' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('fecha_hora')}
                    className="py-2.5 px-3 cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Fecha & Vendedor</span>
                      {sortBy === 'fecha_hora' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th className="py-2.5 px-3">Productos Vendidos</th>
                  <th
                    onClick={() => handleSort('total')}
                    className="py-2.5 px-3 text-right cursor-pointer select-none hover:text-neutral-900 transition-colors"
                  >
                    <div className="flex items-center justify-end space-x-1">
                      <span>Total Venta</span>
                      {sortBy === 'total' ? (sortDir === 'asc' ? <ArrowUp size={12} className="text-emerald-600" /> : <ArrowDown size={12} className="text-emerald-600" />) : <ArrowUpDown size={12} className="opacity-40" />}
                    </div>
                  </th>
                  <th className="py-2.5 px-3 text-center">Estado</th>
                  <th className="py-2.5 px-3 text-center">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {paginatedVentas.map((v, rowIdx) => {
                  const rowKey   = v.id ?? rowIdx;
                  const isExpanded = expandedRowId === rowKey;
                  const isAnulado  = v.status === 'Anulado' || v.status === 'anulada';

                  return (
                    <React.Fragment key={rowKey}>
                      <tr
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`border-b border-neutral-100 transition-colors font-semibold cursor-pointer select-none ${
                          isAnulado ? 'bg-rose-50/50 hover:bg-rose-100/50' : 'hover:bg-neutral-50/80'
                        }`}
                      >
                        <td className="py-3 px-3 font-mono font-black text-neutral-900 flex items-center space-x-2">
                          <span>#{v.numeroBoleta ?? v.id}</span>
                          {v.descuento > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[9px] font-black">
                              <Percent size={10} className="inline mr-0.5" />
                              PROMO
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div>
                            <span className="text-neutral-900 font-bold block">{v.seller}</span>
                            <span className="text-neutral-400 font-mono text-[10px]">{v.fecha}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-1">
                            {(v.items ?? []).slice(0, 2).map((item, idx) => (
                              <div key={idx} className="text-xs text-neutral-800 truncate max-w-[220px]">
                                <span className="font-black text-neutral-600">{item.qty} {item.qty === 1 ? 'unidad' : 'unidades'}</span>
                                <span className="mx-1 text-neutral-400">—</span>
                                <span className="font-medium text-neutral-700">{item.name}</span>
                              </div>
                            ))}
                            {v.items?.length > 2 && (
                              <span className="text-[10px] text-neutral-400">+{v.items.length - 2} más</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className={`font-black text-sm block ${isAnulado ? 'text-rose-600 line-through' : 'text-emerald-600'}`}>
                            {formatBsVal(v.total)}
                          </span>
                          {(v.descuento ?? 0) > 0 && (
                            <span className="text-[9px] text-amber-700 font-bold block">Dcto: {formatBsVal(v.descuento)}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            isAnulado
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          }`}>
                            {v.status}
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

                      {/* Expanded Row Content Detail */}
                      {isExpanded && (
                        <tr className="bg-neutral-50/90 border-b border-neutral-200">
                          <td colSpan={6} className="p-4">
                            <div className="p-4 bg-white rounded-2xl border border-neutral-200/80 shadow-2xs space-y-3 animate-fade-in">

                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-neutral-100 pb-2.5">
                                <div className="flex items-center space-x-3 text-xs">
                                  <span className="font-black text-neutral-900">Detalle de Venta #{v.numeroBoleta ?? v.id}</span>
                                  <span className="text-neutral-400">•</span>
                                  <span className="text-neutral-600 font-medium flex items-center space-x-1">
                                    <FileText size={12} className="text-blue-600" />
                                    <span>Vendedor: <strong>{v.seller}</strong></span>
                                  </span>
                                </div>
                              </div>

                              {/* Itemized Table */}
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="text-neutral-400 font-bold uppercase tracking-wider text-[10px]">
                                      <th className="py-1 px-2">Producto</th>
                                      <th className="py-1 px-2 text-center">Cantidad</th>
                                      <th className="py-1 px-2 text-right">Precio Unitario</th>
                                      <th className="py-1 px-2 text-right">Subtotal</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(v.items ?? []).map((it, idx) => (
                                      <tr key={idx} className="border-t border-neutral-100 font-semibold">
                                        <td className="py-1.5 px-2 text-neutral-900">{it.name}</td>
                                        <td className="py-1.5 px-2 text-center font-bold text-neutral-700">{it.qty} {it.qty === 1 ? 'unidad' : 'unidades'}</td>
                                        <td className="py-1.5 px-2 text-right text-neutral-600">{formatBsVal(it.price)}</td>
                                        <td className="py-1.5 px-2 text-right font-black text-neutral-900">{formatBsVal(it.subtotal)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              {/* Footer Breakdown */}
                              {(v.descuento ?? 0) > 0 && (
                                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex justify-between items-center">
                                  <span>Descuento Aplicado</span>
                                  <span>- {formatBsVal(v.descuento)}</span>
                                </div>
                              )}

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

    </div>
  );
};

export default VentasTab;