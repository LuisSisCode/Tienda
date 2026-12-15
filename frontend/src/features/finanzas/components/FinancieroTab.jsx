import React, { useState, useMemo, useEffect } from 'react';
import { 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  Search, 
  PieChart as PieChartIcon, 
  ArrowUpRight, 
  ArrowDownRight,
  FileText,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  BarChart3,
  CheckCircle2,
  Calendar,
  Info,
  Building2,
  PackageCheck,
  Vault
} from 'lucide-react';
import { TableSkeleton, ChartSkeleton, KpiSkeleton } from '../../reportes/components/SkeletonLoader';
import Pagination from '../../../shared/ui/Pagination';
import EmptyState from '../../../shared/ui/EmptyState';
import Button from '../../../shared/ui/Button';
import useDebounce from '../../../shared/hooks/useDebounce';
import { useReporteFinancieroV2 } from '../../reportes/_hooks/useReportes';
import MiniSparkline from '../../../shared/ui/MiniSparkline';
import KpiCard from '../../../shared/ui/KpiCard';
import DesgloseGastosOperativos from './DesgloseGastosOperativos';
import EvolucionPerdidasGananciasChart from './EvolucionPerdidasGananciasChart';

const FinancieroTab = ({ apiParams = {}, data: parentData = null, isLoading: parentIsLoading = false, isFetching: parentIsFetching = false, isError: parentIsError = false }) => {
  // Table Controls State
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);

  const [tipoFilter, setTipoFilter] = useState('todos');
  const [catFilter, setCatFilter] = useState('todos');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sortBy, setSortBy] = useState('fecha_hora');
  const [sortDir, setSortDir] = useState('desc');

  // Combine parent apiParams with local interactive table controls
  const queryParams = useMemo(() => {
    return {
      ...apiParams,
      ...(debouncedSearch && { buscar: debouncedSearch }),
      ...(tipoFilter !== 'todos' && { tipo: tipoFilter }),
      ...(catFilter !== 'todos' && { categoria: catFilter }),
      ...(sortBy && { sort_by: sortBy, sort_dir: sortDir }),
      page: currentPage,
      per_page: pageSize,
    };
  }, [apiParams, debouncedSearch, tipoFilter, catFilter, sortBy, sortDir, currentPage, pageSize]);

  // Query API
  const { data, isLoading, isFetching, isError } = useReporteFinancieroV2(queryParams);

  // Reset page to 1 on filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, tipoFilter, catFilter, sortBy, sortDir, pageSize]);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 animate-fade-in font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiSkeleton /><KpiSkeleton /><KpiSkeleton /><KpiSkeleton />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <ChartSkeleton /><ChartSkeleton />
        </div>
        <TableSkeleton rows={8} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-white rounded-3xl border border-rose-100 shadow-sm animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
          <Wallet size={32} />
        </div>
        <h2 className="text-lg font-black text-neutral-800 mb-2">Error de Conexión</h2>
        <p className="text-sm text-neutral-500 font-medium text-center max-w-md mb-6">
          No se pudieron cargar los datos financieros. Verifique su conexión o intente nuevamente.
        </p>
        <Button onClick={() => window.location.reload()} variant="outline" className="text-rose-600 border-rose-200 hover:bg-rose-50 font-bold px-6">
          Reintentar
        </Button>
      </div>
    );
  }

  const isFallback = !data;
  if (isFallback) {
    return (
      <div className="p-4 bg-white rounded-3xl border border-neutral-200">
        <EmptyState
          icon={Wallet}
          title="Sin datos registrados"
          description="No hay registros en el período seleccionado."
        />
      </div>
    );
  }

  const moneda = data?.moneda ?? 'Bs';
  const kpis = data?.kpis ?? null;
  const snapshot = data?.capital_snapshot ?? kpis?.capital_snapshot ?? null;

  // Extraer KPIs Numéricos con compatibilidad total
  const totalIngresos = kpis?.total_ingresos?.valor ?? kpis?.ingresos_totales?.amount ?? data?.resumen_lateral?.total_ingresos ?? 0;
  const varIngresos   = kpis?.total_ingresos?.variacion_pct ?? kpis?.ingresos_totales?.trend ?? null;

  const totalGastos   = kpis?.total_gastos?.valor ?? kpis?.gastos_operativos?.amount ?? data?.resumen_lateral?.total_gastos ?? 0;
  const varGastos     = kpis?.total_gastos?.variacion_pct ?? kpis?.gastos_operativos?.trend ?? null;

  const balanceNeto   = kpis?.balance_neto?.valor ?? kpis?.balance_neto?.amount ?? data?.resumen_lateral?.balance_neto ?? 0;
  const varBalance    = kpis?.balance_neto?.variacion_pct ?? kpis?.balance_neto?.trend ?? null;

  const totalRetiros  = kpis?.total_retiros?.valor ?? kpis?.retiros_personales?.amount ?? 0;
  const varRetiros    = kpis?.total_retiros?.variacion_pct ?? kpis?.retiros_personales?.trend ?? null;

  const capitalTiendaCalculado = snapshot?.capital_total_tienda ?? kpis?.capital_total?.amount ?? null;
  const valorInventario = snapshot?.valor_inventario_costo ?? kpis?.capital_total?.desglose?.valor_inventario ?? 0;
  const saldoLiquidoCaja = snapshot?.saldo_liquido_caja ?? kpis?.capital_total?.desglose?.saldo_caja ?? null;
  const rentabilidadPct = kpis?.margen_rentabilidad?.valor ?? (totalIngresos > 0 ? Number(((balanceNeto / totalIngresos) * 100).toFixed(1)) : 0.0);
  const fechaCalculo = snapshot?.fecha_calculo ?? kpis?.capital_total?.fecha_calculo ?? null;

  const donutGastos = data?.donuts?.gastos_por_categoria ?? data?.donut_gastos ?? [];
  const evolucionMensual = data?.evolucion_mensual ?? [];

  const tablaData = data?.tabla?.data ?? [];
  const tablaMeta = data?.tabla?.meta ?? {
    current_page: 1,
    per_page:     pageSize,
    total:        tablaData.length,
    last_page:    1,
  };

  const movimientosNormalizados = tablaData.map(m => {
    let dateStr = m.fecha_formated ?? m.fecha ?? '-';
    if (m.fecha && !m.fecha_formated) {
      try {
        const d = new Date(m.fecha);
        if (!isNaN(d.getTime())) {
          dateStr = d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
        }
      } catch (e) {
        dateStr = m.fecha;
      }
    }
    return {
      id:                     m.id_financiero ?? m.id_movimiento ?? m.id,
      id_display:             m.id ?? `#FIN-${m.id_financiero ?? m.id_movimiento}`,
      date:                   dateStr,
      concept:                m.descripcion ?? m.motivo ?? m.description ?? '-',
      category:               m.categoria ?? 'General',
      type:                   (m.tipo || '').toLowerCase() === 'ingreso' ? 'Ingreso' : 'Egreso',
      amount:                 m.monto ?? 0,
      origen:                 m.origen ?? null,
      clasificacion:          m.clasificacion ?? null,
      clasificacion_faltante: m.clasificacion_faltante ?? false,
    };
  });

  const paginatedMovements = movimientosNormalizados;
  const formatBsVal = (val) => `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6 animate-fade-in font-sans">

      {/* ── 1. FILA DE KPIS PRINCIPALES UNIFICADAS CON EL NUEVO DISEÑO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        
        {/* KPI HERO: Capital Total de la Tienda */}
        <KpiCard
          title="Capital Total Tienda"
          value={capitalTiendaCalculado !== null ? formatBsVal(capitalTiendaCalculado) : 'Sin datos'}
          subtext="Liquidez en caja + valor de inventario"
          period={fechaCalculo ? `al ${fechaCalculo}` : 'Valorización total'}
          trend={null}
          sparkColor="indigo"
          infoTooltip="Valorización total de la boutique: Fondo de caja libre + patrimonio valorizado en inventario al costo."
          icon={Vault}
          iconClassName="bg-indigo-50 text-indigo-600 border border-indigo-100"
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.capital ?? (balanceNeto + valorInventario),
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Balance Neto */}
        <KpiCard
          title="Balance Neto"
          value={formatBsVal(balanceNeto)}
          subtext="Resultado contable: ingresos menos egresos"
          period="vs. período anterior"
          trend={varBalance !== null ? Number(varBalance) : null}
          sparkColor="emerald"
          infoTooltip="Resultado contable del período: todos los ingresos registrados en caja menos todos los egresos."
          icon={Wallet}
          iconClassName={balanceNeto >= 0 ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600 border border-rose-100'}
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.balance ?? (m.ingresos - m.gastos),
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Ingresos Totales */}
        <KpiCard
          title="Ingresos Totales"
          value={formatBsVal(totalIngresos)}
          subtext="Recaudado por ventas, alquileres y multas"
          period="vs. período anterior"
          trend={varIngresos !== null ? Number(varIngresos) : null}
          sparkColor="blue"
          infoTooltip="Dinero recaudado por ventas directas, cobros de alquileres y multas en el período."
          icon={ArrowUpRight}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.ingresos,
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Gastos Operativos */}
        <KpiCard
          title="Gastos Operativos"
          value={formatBsVal(totalGastos)}
          subtext="Egresos de local, nómina y servicios"
          period="vs. período anterior"
          trend={varGastos !== null ? Number(varGastos) : null}
          trendType={varGastos > 0 ? 'negative' : (varGastos < 0 ? 'positive' : 'neutral')}
          sparkColor="amber"
          infoTooltip="Egresos corrientes del negocio: alquiler de local, servicios, nómina e insumos."
          icon={TrendingDown}
          iconClassName="bg-amber-50 text-amber-600 border border-amber-100"
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.gastos,
          }))}
          formatSparkValue={formatBsVal}
        />

      </div>
      
      {/* ── 2. SECCIÓN INFERIOR: DESGLOSE DE GASTOS (COLUMNA IZQ: 67%) + COLUMNA DERECHA DUAL (33%): RETIROS PERSONALES Y CAPITAL ─────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        
        {/* COLUMNA IZQUIERDA: DESGLOSE DE GASTOS OPERATIVOS POR CATEGORÍA (66–68% ~ xl:col-span-8) */}
        <DesgloseGastosOperativos
          data={donutGastos}
          moneda={moneda}
          periodoNombre="Período seleccionado"
          variacionPeriodo={varGastos}
          className="xl:col-span-8 h-full"
        />

        {/* COLUMNA DERECHA: COLUMNA VERTICAL DIVIDIDA 50/50 (32–35% ~ xl:col-span-4) */}
        <div className="xl:col-span-4 flex flex-col justify-between gap-6 h-full">
          
          {/* 1. PARTE SUPERIOR (50%): RETIROS PERSONALES */}
          <KpiCard
            title="Retiros Personales"
            value={formatBsVal(totalRetiros)}
            subtext="Uso personal de socios / dueños"
            period="vs. período anterior"
            trend={varRetiros !== null ? Number(varRetiros) : null}
            trendType="neutral"
            sparkColor="purple"
            infoTooltip="Capital extraído fuera del presupuesto comercial para fines personales de socios o propietarios."
            icon={DollarSign}
            iconClassName="bg-purple-50 text-purple-600 border border-purple-100"
            sparkData={evolucionMensual.map(m => ({
              date: m.mes || m.label || 'Mes',
              label: m.mes || m.label || 'Mes',
              value: m.retiros ?? 0,
            }))}
            formatSparkValue={formatBsVal}
            className="flex-1"
          />

          {/* 2. PARTE INFERIOR (50%): DESGLOSE DE CAPITAL & PATRIMONIO */}
          <div className="p-6 rounded-[20px] bg-white border border-neutral-200/80 shadow-xs space-y-4 flex flex-col justify-between flex-1" style={{ minHeight: '215px' }}>
            <div className="border-b border-neutral-100 pb-2.5">
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2">
                <Building2 size={16} className="text-blue-600" />
                <span>Desglose de Capital & Patrimonio</span>
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium">Composición del valor financiero total de la boutique</p>
            </div>

            <div className="space-y-3">
              {/* Capital Total Destacado */}
              <div className="p-3.5 rounded-xl bg-neutral-900 text-white flex items-center justify-between shadow-xs">
                <div>
                  <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block">Capital Total Tienda</span>
                  <span className="text-lg font-black text-white mt-0.5 block tabular-nums font-mono">
                    {capitalTiendaCalculado !== null ? `${moneda} ${capitalTiendaCalculado.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Sin datos'}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-lg bg-neutral-800 text-blue-400 flex items-center justify-center font-bold border border-neutral-700">
                  <Vault size={18} />
                </div>
              </div>

              {/* Sub-bloque 1: Valor del Inventario Comercial */}
              <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <PackageCheck size={14} className="text-blue-700" />
                    <span className="text-[10px] font-bold text-blue-900 uppercase">Activo en Inventario</span>
                  </div>
                  <span className="text-sm font-extrabold text-blue-800 mt-0.5 block tabular-nums font-mono">
                    {valorInventario !== null ? `${moneda} ${valorInventario.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Sin datos'}
                  </span>
                </div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">Mercadería</span>
              </div>

              {/* Sub-bloque 2: Liquidez Disponible en Caja */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-100 flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <Wallet size={14} className="text-emerald-700" />
                    <span className="text-[10px] font-bold text-emerald-900 uppercase">Liquidez Líquida Caja</span>
                  </div>
                  <span className="text-sm font-extrabold text-emerald-800 mt-0.5 block tabular-nums font-mono">
                    {saldoLiquidoCaja !== null ? `${moneda} ${saldoLiquidoCaja.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Sin datos'}
                  </span>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">Efectivo/Banco</span>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] font-bold">
              <span className="text-neutral-500">Rentabilidad Operativa:</span>
              <span className="text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 font-extrabold">
                {String(rentabilidadPct).replace('.', ',')}%
              </span>
            </div>
          </div>

        </div>

      </div>

      {/* ── 3. GRÁFICO DE EVOLUCIÓN MENSUAL (P&L ÚLTIMOS MESES) ─────────── */}
      <EvolucionPerdidasGananciasChart
        data={evolucionMensual}
        moneda={moneda}
      />

      {/* ── 4. TABLA INTERACTIVA DE MOVIMIENTOS FINANCIEROS (vw_libro_caja) ─ */}
      <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-4">
        
        {/* Header + Buscador + Chips Filtro */}
        <div className="flex flex-col space-y-3 border-b border-neutral-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2">
                <Wallet size={16} className="text-emerald-600" />
                <span>Libro de Caja y Registro Cronológico de Movimientos</span>
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium">Trazabilidad detallada de entradas, salidas y origen de los fondos</p>
            </div>

            <div className="flex items-center space-x-2">
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar por concepto o categoría..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 bg-neutral-50"
                />
              </div>
            </div>
          </div>

          {/* Quick Filter Chips (Tipo: Ingreso / Egreso) & Page Size Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center space-x-1.5">
              <span className="text-[10px] font-bold text-neutral-400 uppercase mr-1">Tipo:</span>
              {[
                { label: 'Todos', value: 'todos' },
                { label: 'Ingresos', value: 'ingreso' },
                { label: 'Egresos', value: 'egreso' },
              ].map((tf) => (
                <button
                  key={tf.value}
                  type="button"
                  onClick={() => {
                    setTipoFilter(tf.value);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                    tipoFilter === tf.value
                      ? tf.value === 'egreso'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                        : tf.value === 'ingreso'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                      : 'bg-neutral-100/80 text-neutral-600 border-neutral-200/60 hover:bg-neutral-200'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2 text-xs font-semibold text-neutral-500">
              <span>Registros por página:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-neutral-50 border border-neutral-200 rounded-lg px-2 py-1 text-xs font-bold text-neutral-700 focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tabla Registros Cronológicos */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-50/80 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                <th className="py-2.5 px-3 cursor-pointer hover:text-neutral-700" onClick={() => handleSort('fecha')}>
                  <div className="flex items-center space-x-1">
                    <span>Fecha & Hora</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th className="py-2.5 px-3">ID Movimiento</th>
                <th className="py-2.5 px-3 cursor-pointer hover:text-neutral-700" onClick={() => handleSort('descripcion')}>
                  <div className="flex items-center space-x-1">
                    <span>Concepto / Descripción</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th className="py-2.5 px-3">Categoría BD</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3 text-right cursor-pointer hover:text-neutral-700" onClick={() => handleSort('monto')}>
                  <div className="flex items-center justify-end space-x-1">
                    <span>Monto ({moneda})</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {paginatedMovements.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-400 font-medium">
                    No se encontraron movimientos financieros con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                paginatedMovements.map((mov) => {
                  const isIngreso = mov.type === 'Ingreso';
                  return (
                    <tr key={mov.id} className="hover:bg-neutral-50/60 transition-colors font-medium">
                      <td className="py-3 px-3 text-neutral-500 font-medium whitespace-nowrap">
                        {mov.date}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] font-bold text-neutral-600">
                        {mov.id}
                      </td>
                      <td className="py-3 px-3 font-bold text-neutral-800 max-w-xs truncate" title={mov.concept}>
                        {mov.concept}
                      </td>
                      <td className="py-3 px-3 text-neutral-600">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 font-semibold text-[11px]">
                          {mov.category}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isIngreso
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {isIngreso ? 'Ingreso' : 'Egreso'}
                        </span>
                      </td>
                      <td className={`py-3 px-3 text-right font-black tabular-nums font-mono text-xs ${
                        isIngreso ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {isIngreso ? '+' : '-'}{moneda} {Number(mov.amount).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación Backend */}
        {tablaMeta.total > 0 && (
          <Pagination
            currentPage={tablaMeta.current_page ?? currentPage}
            totalPages={tablaMeta.last_page ?? 1}
            totalItems={tablaMeta.total}
            pageSize={tablaMeta.per_page ?? pageSize}
            onPageChange={(p) => setCurrentPage(p)}
          />
        )}


      </div>

    </div>
  );
};

export default FinancieroTab;
