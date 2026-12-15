import React, { useState, useEffect } from 'react';
import { PieChart, Database, ArrowUpRight, Calculator } from 'lucide-react';

/**
 * Componente: DesgloseGastosOperativos
 * 
 * Tarjeta premium de desglose de gastos operativos por categoría tipo SaaS/ERP.
 * Formato numérico boliviano (es-BO), soporte null-safe para datos reales y
 * banner inferior de total acumulado.
 */

const CATEGORIAS_DEFAULT = [
  {
    id: 'personal',
    nombre: 'Personal & Comisiones',
    descripcion: 'Nómina, bonos y comisiones de ventas',
    monto: 5400,
    porcentaje: 43,
    color: '#F43F5E',
    bgLight: 'bg-rose-50/60',
    borderLight: 'border-rose-100',
  },
  {
    id: 'alquiler',
    nombre: 'Alquiler de Local Comercial',
    descripcion: 'Canon mensual de arrendamiento',
    monto: 3200,
    porcentaje: 25,
    color: '#8B5CF6',
    bgLight: 'bg-purple-50/60',
    borderLight: 'border-purple-100',
  },
];

const DesgloseGastosOperativos = ({
  data = null,
  moneda = 'Bs',
  periodoNombre = 'Período seleccionado',
  variacionPeriodo = null,
  onVerBaseDatos,
  className = '',
}) => {
  const [animated, setAnimated] = useState(false);
  const [hoveredCategory, setHoveredCategory] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const categorias = data && data.length > 0 ? data.map((item, idx) => ({
    id: item.id || `cat-${idx}`,
    nombre: item.nombre || item.name || 'Categoría',
    descripcion: item.descripcion || '',
    monto: item.monto || item.amount || 0,
    porcentaje: item.percent || item.porcentaje || 0,
    color: item.color || CATEGORIAS_DEFAULT[idx % CATEGORIAS_DEFAULT.length].color,
    bgLight: CATEGORIAS_DEFAULT[idx % CATEGORIAS_DEFAULT.length]?.bgLight || 'bg-neutral-50',
    borderLight: CATEGORIAS_DEFAULT[idx % CATEGORIAS_DEFAULT.length]?.borderLight || 'border-neutral-100',
  })) : [];

  const totalGastos = categorias.reduce((sum, c) => sum + c.monto, 0);

  const radius = 72;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let accumulatedOffset = 0;
  const donutSlices = categorias.map((cat) => {
    const strokeDasharray = (cat.porcentaje / 100) * circumference;
    const strokeDashoffset = -accumulatedOffset;
    accumulatedOffset += strokeDasharray;

    return {
      ...cat,
      strokeDasharray,
      strokeDashoffset,
    };
  });

  return (
    <div className={`w-full bg-white rounded-[20px] border border-neutral-200/80 shadow-xs p-6 sm:p-8 font-sans flex flex-col justify-between ${className}`}>
      
      <div>
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-neutral-100">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100/80 shrink-0 shadow-2xs">
              <PieChart size={20} strokeWidth={2.2} />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black text-neutral-900 uppercase tracking-wider flex items-center gap-2 leading-tight">
                DESGLOSE DE GASTOS OPERATIVOS POR CATEGORÍA
              </h2>
              <p className="text-xs text-neutral-500 font-medium mt-0.5">
                Clasificación de egresos en el período seleccionado
              </p>
            </div>
          </div>

          {onVerBaseDatos && (
            <button
              onClick={onVerBaseDatos}
              type="button"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-neutral-100/80 hover:bg-neutral-200/60 text-neutral-700 font-bold text-xs rounded-xl border border-neutral-200/70 transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
            >
              <Database size={14} className="text-neutral-500" />
              <span>Categorías BD</span>
            </button>
          )}
        </div>

        {/* Grid Contenido: Donut SVG + Leyenda */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
          
          {/* Gráfico Donut */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-neutral-100 pb-6 lg:pb-0 lg:pr-6">
            <div className="relative flex items-center justify-center w-52 h-52 sm:w-56 sm:h-56 my-2">
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 200 200"
                className="transform -rotate-90 filter drop-shadow-xs"
              >
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="transparent"
                  stroke="#F3F4F6"
                  strokeWidth={strokeWidth}
                />

                {donutSlices.map((slice) => {
                  const isHovered = hoveredCategory === slice.id;
                  return (
                    <circle
                      key={slice.id}
                      cx="100"
                      cy="100"
                      r={radius}
                      fill="transparent"
                      stroke={slice.color}
                      strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={`${animated ? slice.strokeDasharray : 0} ${circumference}`}
                      strokeDashoffset={slice.strokeDashoffset}
                      strokeLinecap="butt"
                      className="transition-all duration-700 ease-out cursor-pointer hover:opacity-90"
                      onMouseEnter={() => setHoveredCategory(slice.id)}
                      onMouseLeave={() => setHoveredCategory(null)}
                    />
                  );
                })}

                <circle cx="100" cy="100" r={radius - strokeWidth / 2 - 2} fill="white" />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2 pointer-events-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 block">
                  TOTAL GASTOS
                </span>
                <span className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight mt-0.5 block whitespace-nowrap">
                  {moneda} {totalGastos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="mt-4 w-full flex items-center justify-center">
              {variacionPeriodo !== null && variacionPeriodo !== undefined ? (
                <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-rose-50/80 border border-rose-100/90 text-rose-700 text-xs font-bold shadow-2xs">
                  <span className="inline-flex items-center text-rose-600 font-black">
                    <ArrowUpRight size={14} className="mr-0.5" />
                    {variacionPeriodo >= 0 ? '+' : ''}{String(variacionPeriodo).replace('.', ',')}%
                  </span>
                  <span className="text-neutral-400 font-normal">|</span>
                  <span className="text-neutral-500 font-medium">vs. período anterior</span>
                </div>
              ) : (
                <span className="text-[11px] text-neutral-400 font-medium italic">
                  — sin datos previos de comparación
                </span>
              )}
            </div>
          </div>

          {/* Lista de Categorías */}
          <div className="lg:col-span-8 space-y-3 max-h-[360px] sm:max-h-[380px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-neutral-200 hover:scrollbar-thumb-neutral-300">
            {categorias.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-400 italic">
                No hay gastos registrados para el período seleccionado.
              </div>
            ) : (
              categorias.map((cat) => {
                const isHovered = hoveredCategory === cat.id;
                const pctFormatted = String(cat.porcentaje).replace('.', ',');

                return (
                  <div
                    key={cat.id}
                    onMouseEnter={() => setHoveredCategory(cat.id)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                      isHovered 
                        ? 'bg-neutral-50 border-neutral-300 shadow-2xs scale-[1.01]' 
                        : `${cat.bgLight} ${cat.borderLight}`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center space-x-3 min-w-0">
                        <span 
                          className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs" 
                          style={{ backgroundColor: cat.color }}
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-black text-neutral-900 block truncate">
                            {cat.nombre}
                          </span>
                          {cat.descripcion && (
                            <span className="text-[10px] text-neutral-500 font-medium truncate block">
                              {cat.descripcion}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-black text-neutral-900 font-mono block">
                          {moneda} {cat.monto.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] font-bold text-neutral-500">
                          {pctFormatted}% del total
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-neutral-200/60 h-1.5 rounded-full mt-2.5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ 
                          width: `${animated ? cat.porcentaje : 0}%`, 
                          backgroundColor: cat.color 
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

        </div>
      </div>

      {/* BANNER RESTAURADO: TOTAL DE GASTOS OPERATIVOS */}
      <div className="mt-6 w-full p-4 sm:p-5 rounded-2xl bg-neutral-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm border border-neutral-800 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-800 text-rose-400 flex items-center justify-center shrink-0 border border-neutral-700 shadow-2xs">
            <Calculator size={20} />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider leading-tight">
              Total de Gastos Operativos
            </h4>
            <p className="text-xs text-neutral-400 font-medium mt-0.5">
              {periodoNombre}
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-xs text-neutral-400 font-semibold block uppercase tracking-wider text-[10px]">
            TOTAL ACUMULADO
          </span>
          <span className="text-xl sm:text-2xl font-black text-rose-400 font-mono tracking-tight block leading-none mt-1">
            {moneda} {totalGastos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

    </div>
  );
};

export default DesgloseGastosOperativos;
