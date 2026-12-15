import React, { useState } from 'react';
import { 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  Sparkles, 
  Users, 
  ArrowUpRight,
  ArrowDownRight,
  Award,
  Info
} from 'lucide-react';
import { KpiSkeleton, ChartSkeleton, TableSkeleton } from './SkeletonLoader';

import MiniSparkline from '../../../shared/ui/MiniSparkline';
import TopProductosDemandadosCard from './TopProductosDemandadosCard';
import ComparativaIngresosMesBarChart from './ComparativaIngresosMesBarChart';

import KpiCard from '../../../shared/ui/KpiCard';

const ResumenTab = ({ data = null, isLoading = false, isFetching = false, isError = false }) => {
  const [hoveredBar, setHoveredBar] = useState(null);

  if (isLoading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiSkeleton /><KpiSkeleton /><KpiSkeleton /><KpiSkeleton />
        </div>
        <ChartSkeleton />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <TableSkeleton rows={4} />
          <TableSkeleton rows={3} />
        </div>
      </div>
    );
  }

  const isFallback = !data || isError;

  const moneda = data?.moneda ?? 'Bs';
  const kpis = data?.kpis ?? null;

  const utilidadNetaAmount = kpis?.utilidad_neta?.amount ?? 0;
  const utilidadNetaTrend = kpis?.utilidad_neta?.variacion_anual_pct ?? kpis?.utilidad_neta?.trend ?? null;

  const ingresosTotalesAmount = kpis?.ingresos_totales?.amount ?? 0;
  const ingresosTotalesTrend = kpis?.ingresos_totales?.variacion_anual_pct ?? kpis?.ingresos_totales?.trend ?? null;

  const gastosTotalesAmount = kpis?.gastos_totales?.amount ?? 0;
  const gastosTotalesTrend = kpis?.gastos_totales?.variacion_anual_pct ?? kpis?.gastos_totales?.trend ?? null;

  const rendimientoAlquileresAmount = kpis?.rendimiento_alquileres?.amount ?? 0;
  const rendimientoAlquileresActive = kpis?.rendimiento_alquileres?.activeCount ?? 0;
  const rendimientoAlquileresTrend = kpis?.rendimiento_alquileres?.variacion_anual_pct ?? kpis?.rendimiento_alquileres?.trend ?? null;

  const evolucionComercial = data?.evolucion_comercial ?? [];
  const topProductos = data?.top_productos ?? [];
  const desempenoVendedores = data?.desempeno_vendedores ?? [];

  const maxVal = evolucionComercial.length > 0 
    ? Math.max(100, ...evolucionComercial.map(item => Math.max(item.ventas, item.alquileres, item.total_anio_anterior || 0)))
    : 100;

  const totalGeneradoVendedores = (desempenoVendedores || []).reduce((acc, u) => acc + Number(u.total_generado || u.revenue || 0), 0);

  const formatBsVal = (val) => `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      
      {/* ── 4 TARJETAS KPI UNIFICADAS CON EL NUEVO DISEÑO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        
        {/* HERO: Utilidad Operativa */}
        <KpiCard
          title="Utilidad Operativa"
          value={formatBsVal(utilidadNetaAmount)}
          subtext="Resultado de ventas y alquileres"
          period="vs. año anterior"
          trend={utilidadNetaTrend !== null ? Number(utilidadNetaTrend) : null}
          sparkColor="emerald"
          infoTooltip="Resultado neto de la actividad comercial directa (ventas y alquileres), sin incluir transferencias manuales."
          icon={Sparkles}
          iconClassName="bg-emerald-50 text-emerald-600 border border-emerald-100"
          sparkData={evolucionComercial.map(i => ({
            date: i.mes || i.label || 'Mes',
            label: i.mes || i.label || 'Mes',
            value: (i.ventas || 0) + (i.alquileres || 0) - (i.gastos || 0),
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Dinero Ingresado */}
        <KpiCard
          title="Dinero Ingresado"
          value={formatBsVal(ingresosTotalesAmount)}
          subtext="Total recaudado por ventas y alquileres"
          period="vs. año anterior"
          trend={ingresosTotalesTrend !== null ? Number(ingresosTotalesTrend) : null}
          sparkColor="blue"
          infoTooltip="Todo el dinero recaudado en la tienda por ventas directas de prendas y contratos de alquiler."
          icon={DollarSign}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={evolucionComercial.map(i => ({
            date: i.mes || i.label || 'Mes',
            label: i.mes || i.label || 'Mes',
            value: (i.ventas || 0) + (i.alquileres || 0),
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Gastos del Negocio */}
        <KpiCard
          title="Gastos del Negocio"
          value={formatBsVal(gastosTotalesAmount)}
          subtext="Egresos operativos del período"
          period="vs. año anterior"
          trend={gastosTotalesTrend !== null ? Number(gastosTotalesTrend) : null}
          trendType={gastosTotalesTrend > 0 ? 'negative' : (gastosTotalesTrend < 0 ? 'positive' : 'neutral')}
          sparkColor="amber"
          infoTooltip="Pagos registrados por alquiler de local, servicios, sueldos, suministros y mantenimiento."
          icon={TrendingDown}
          iconClassName="bg-amber-50 text-amber-600 border border-amber-100"
          sparkData={evolucionComercial.map(i => ({
            date: i.mes || i.label || 'Mes',
            label: i.mes || i.label || 'Mes',
            value: i.gastos || 0,
          }))}
          formatSparkValue={formatBsVal}
        />

        {/* Dinero de Alquileres */}
        <KpiCard
          title="Dinero de Alquileres"
          value={formatBsVal(rendimientoAlquileresAmount)}
          subtext={`${rendimientoAlquileresActive} ${rendimientoAlquileresActive === 1 ? 'prenda en uso' : 'prendas en uso'}`}
          period="vs. año anterior"
          trend={rendimientoAlquileresTrend !== null ? Number(rendimientoAlquileresTrend) : null}
          sparkColor="purple"
          infoTooltip="Total recaudado por servicios de alquiler de trajes, vestidos y multas por retraso/daño."
          icon={TrendingUp}
          iconClassName="bg-purple-50 text-purple-600 border border-purple-100"
          sparkData={evolucionComercial.map(i => ({
            date: i.mes || i.label || 'Mes',
            label: i.mes || i.label || 'Mes',
            value: i.alquileres || 0,
          }))}
          formatSparkValue={formatBsVal}
        />
      </div>

      {/* ── Gráfico de Columnas Agrupadas y Apiladas: Comparativa de Ingresos por Mes ── */}
      <ComparativaIngresosMesBarChart
        data={evolucionComercial}
        moneda={moneda}
      />

      {/* ── Bloques Secundarios: Top Productos & Ventas por Vendedor ───── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        
        {/* Bloque: Top Productos Más Demandados */}
        <TopProductosDemandadosCard
          data={topProductos}
          title="TOP PRODUCTOS MÁS DEMANDADOS"
          subtitle="Ranking por ingresos acumulados en el período (Ventas + Alquileres)"
          moneda={moneda}
        />

        {/* Bloque: Ventas por Vendedor / Usuario */}
        <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3">
          <div className="flex justify-between items-center border-b border-neutral-100 pb-2.5">
            <div>
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-1.5">
                <Users size={16} className="text-blue-600" />
                <span>Ventas por Vendedor / Usuario</span>
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium">Rendimiento por operador de caja y asesoría</p>
            </div>
            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
              {desempenoVendedores.length} Usuarios
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {desempenoVendedores.length === 0 ? (
              <p className="text-center text-neutral-400 text-xs py-6 font-medium">Sin datos de vendedores en el período</p>
            ) : (
              desempenoVendedores.map((user, idx) => {
                const uid = user.id_usuario || user.id || `v-${idx}`;
                const nombre = user.nombre || user.name || 'Vendedor';
                const revenue = Number(user.total_generado || user.revenue || 0);
                const salesCount = (user.ventas_count ?? user.salesCount ?? 0) + (user.alquileres_count ?? 0);
                const pct = totalGeneradoVendedores > 0 ? (revenue / totalGeneradoVendedores) * 100 : Number(user.percentage || 0);

                return (
                  <div key={uid} className="p-3 bg-neutral-50/80 rounded-xl border border-neutral-100 space-y-2.5 hover:border-neutral-300 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-black text-xs flex items-center justify-center border border-blue-200">
                          {nombre.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-neutral-800">{nombre}</h4>
                          <p className="text-[10px] text-neutral-400 font-semibold">{user.role || 'Asesor comercial'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-neutral-900 block">
                          {moneda} {revenue.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-blue-600 font-bold">
                          {salesCount} transacciones
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-neutral-200/80 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-blue-600 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

    </div>
  );

};

export default ResumenTab;
