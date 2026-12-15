import React from 'react';
import { 
  ArrowUpRight, 
  ArrowDownRight, 
  Search,
  BookOpen
} from 'lucide-react';
import Pagination from '../../../shared/ui/Pagination';
import KpiCard from '../../../shared/ui/KpiCard';

const MovimientosTab = ({
  moneda = 'Bs',
  totalIngresosVal = 0,
  totalGastosVal = 0,
  balanceNetoVal = 0,
  varIngresosVal = null,
  varGastosVal = null,
  varBalanceVal = null,
  evolucionMensual = [],
  movimientosQuery,
  tblMovements = [],
  tblMeta = { current_page: 1, last_page: 1, total: 0 },
  searchTerm,
  setSearchTerm,
  currentPage,
  setCurrentPage
}) => {
  const formatBsVal = (val) => `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-4 animate-fade-in font-sans">
      
      {/* Métricas Top Unificadas con Sparklines */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          title="Ingresos Totales"
          value={formatBsVal(totalIngresosVal)}
          subtext="Entradas registradas en el mes"
          period="vs. período anterior"
          trend={varIngresosVal !== null ? Number(varIngresosVal) : null}
          sparkColor="blue"
          infoTooltip="Suma de todas las transacciones de ingreso registradas en el libro diario para este mes."
          icon={ArrowUpRight}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.ingresos ?? 0,
          }))}
          formatSparkValue={formatBsVal}
        />

        <KpiCard
          title="Egresos Totales"
          value={formatBsVal(totalGastosVal)}
          subtext="Gastos y retiros del mes"
          period="vs. período anterior"
          trend={varGastosVal !== null ? Number(varGastosVal) : null}
          trendType={varGastosVal > 0 ? 'negative' : (varGastosVal < 0 ? 'positive' : 'neutral')}
          sparkColor="rose"
          infoTooltip="Suma de todos los pagos y salidas de caja contabilizadas en el libro diario para este mes."
          icon={ArrowDownRight}
          iconClassName="bg-rose-50 text-rose-600 border border-rose-100"
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.gastos ?? 0,
          }))}
          formatSparkValue={formatBsVal}
        />

        <KpiCard
          title="Balance Neto Período"
          value={`${balanceNetoVal >= 0 ? '+' : ''}${formatBsVal(balanceNetoVal)}`}
          subtext="Flujo de caja neto del mes"
          period="vs. período anterior"
          trend={varBalanceVal !== null ? Number(varBalanceVal) : null}
          trendType={balanceNetoVal >= 0 ? 'positive' : 'negative'}
          sparkColor="emerald"
          infoTooltip="Diferencia directa entre los ingresos totales y egresos totales acumulados."
          icon={BookOpen}
          iconClassName={balanceNetoVal >= 0 ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600 border border-rose-100'}
          sparkData={evolucionMensual.map(m => ({
            date: m.mes || m.label || 'Mes',
            label: m.mes || m.label || 'Mes',
            value: m.balance ?? ((m.ingresos ?? 0) - (m.gastos ?? 0)),
          }))}
          formatSparkValue={formatBsVal}
        />
      </div>

      {/* Tabla de Libro Diario */}
      <div className="bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
        {movimientosQuery.isError && (
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-xs font-bold leading-relaxed">
            ⚠️ Error al cargar movimientos: {movimientosQuery.error?.response?.data?.message ?? movimientosQuery.error?.message}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider">
              Asientos del Libro Diario Cronológico
            </h3>
            <p className="text-[10px] text-neutral-400 font-medium mt-0.5">Asientos contables y transacciones verificables</p>
          </div>
          
          <div className="flex items-center space-x-2 text-xs">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-neutral-400" />
              <input 
                type="text" 
                placeholder="Buscar concepto o comprobante..." 
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-8 pr-3 py-1.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 w-64 bg-neutral-50"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-50/80 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3">Comprobante</th>
                <th className="py-2.5 px-3">Concepto</th>
                <th className="py-2.5 px-3">Categoría</th>
                <th className="py-2.5 px-3">Clasificación</th>
                <th className="py-2.5 px-3 text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {movimientosQuery.isLoading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-400 font-medium">Cargando movimientos contables...</td>
                </tr>
              ) : tblMovements.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-400 font-medium">No hay asientos contables registrados.</td>
                </tr>
              ) : (
                tblMovements.map((mov) => {
                  const isIngreso = (mov.tipo === 'ingreso' || mov.type === 'Ingreso' || mov.categoria?.tipo === 'ingreso');
                  const catNombre = mov.categoria?.nombre || (typeof mov.categoria === 'string' ? mov.categoria : (mov.category || 'General'));
                  const clasifNombre = mov.categoria?.clasificacion ? String(mov.categoria.clasificacion).replace('_', ' ') : (mov.clasificacion ? String(mov.clasificacion).replace('_', ' ') : 'Corriente');
                  const fechaStr = mov.fecha ? new Date(mov.fecha).toLocaleDateString('es-BO') : (mov.fecha_formated || mov.date || '—');

                  return (
                    <tr key={mov.id_financiero || mov.id} className="hover:bg-neutral-50/60 transition-all font-medium">
                      <td className="py-3 px-3 text-neutral-500 whitespace-nowrap">{fechaStr}</td>
                      <td className="py-3 px-3 font-mono text-[11px] font-bold text-neutral-700">{mov.numero_comprobante || mov.comprobante || '—'}</td>
                      <td className="py-3 px-3 font-bold text-neutral-800 max-w-xs truncate" title={mov.descripcion || mov.concept}>{mov.descripcion || mov.concept}</td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 font-semibold text-[11px]">
                          {catNombre}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-neutral-500 capitalize">{clasifNombre}</td>
                      <td className={`py-3 px-3 text-right font-black tabular-nums font-mono text-xs ${
                        isIngreso ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {isIngreso ? '+' : '-'}{moneda} {Number(mov.monto || mov.amount || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación Backend */}
        {tblMeta.total > 0 && (
          <Pagination
            currentPage={tblMeta.current_page ?? currentPage}
            totalPages={tblMeta.last_page ?? 1}
            totalItems={tblMeta.total}
            pageSize={tblMeta.per_page ?? 15}
            onPageChange={(p) => setCurrentPage(p)}
          />
        )}

      </div>

    </div>
  );
};

export default MovimientosTab;
