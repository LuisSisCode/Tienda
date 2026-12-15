import React, { useState, useMemo } from 'react';
import { BarChart3, Calendar, Info } from 'lucide-react';

/**
 * Componente: EvolucionPerdidasGananciasChart
 * 
 * Visualización Gráfica P&L (Pérdidas y Ganancias) adaptable:
 * - MODO A (1 solo mes): Comparativo horizontal compacto de barras Ingresos vs Gastos,
 *   resultado neto, rentabilidad operativa y nota informativa. Sin lienzo ni cajas vacías.
 * - MODO B (2+ meses): Gráfico de barras SVG verticales con escala Y ajustada al valor
 *   máximo real + 12% de resguardo (ej. Bs 3.550 -> tope Bs 4.000).
 * - Cabecera responsiva con 4 tarjetas de igual altura y formato boliviano (es-BO).
 * - Desglose numérico por tarjetas visibles únicamente en Modo B (2+ meses).
 */

const formatCompactValue = (val, moneda = 'Bs') => {
  if (val === 0) return `${moneda} 0`;
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  return `${sign}${moneda} ${abs.toLocaleString('es-BO')}`;
};

const FALLBACK_EVOLUCION = [
  { label: 'Ene', ingresos: 24500, gastos: 11200, utilidad_neta: 13300 },
];

const EvolucionPerdidasGananciasChart = ({
  data = [],
  title = "Evolución de Pérdidas y Ganancias (P&L Mensual)",
  subtitle = "Comportamiento comparativo de Ingresos vs Gastos y Resultado Neto acumulado",
  moneda = "Bs",
  className = "",
}) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const { points, maxVal, ticks, totalIngresos, totalGastos, totalUtilidad } = useMemo(() => {
    let raw = Array.isArray(data) && data.length > 0 ? data : FALLBACK_EVOLUCION;

    const parseVal = (item, keys) => {
      for (const k of keys) {
        if (item[k] !== undefined && item[k] !== null) return Number(item[k]);
      }
      return 0;
    };

    let pts = raw.map((item, i) => {
      const ingresos = parseVal(item, ['ingresos', 'revenue', 'monto_ingresos', 'sales', 'total_ingresos']);
      const gastos = parseVal(item, ['gastos', 'egresos', 'expenses', 'monto_gastos', 'total_gastos']);
      
      let utilidad = item.utilidad_neta !== undefined && item.utilidad_neta !== null 
        ? Number(item.utilidad_neta) 
        : (item.balance !== undefined && item.balance !== null ? Number(item.balance) : (ingresos - gastos));

      const rawMargen = ingresos > 0 ? ((utilidad / ingresos) * 100).toFixed(1) : '0.0';
      const margenPct = String(rawMargen).replace('.', ',');

      return {
        id: i,
        mes: item.label || item.mes || item.month || item.nombre || `Mes ${i + 1}`,
        ingresos,
        gastos,
        utilidad,
        margenPct,
      };
    });

    const tIng = pts.reduce((acc, p) => acc + p.ingresos, 0);
    const tGas = pts.reduce((acc, p) => acc + p.gastos, 0);
    const tUti = pts.reduce((acc, p) => acc + p.utilidad, 0);

    const rawMax = Math.max(
      100,
      ...pts.map(p => Math.max(p.ingresos, p.gastos, Math.abs(p.utilidad)))
    );

    // Modo B: Escala Y ajustada al máximo real + 12% de resguardo (Tope en múltiplos limpios: 1000 / 500)
    const targetMax = rawMax * 1.12;
    const stepsY = 4;
    const rawStep = targetMax / stepsY;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawStep))));
    const residual = rawStep / magnitude;

    let niceResidual;
    if (residual <= 1) niceResidual = 1;
    else if (residual <= 2) niceResidual = 2;
    else if (residual <= 2.5) niceResidual = 2.5;
    else if (residual <= 5) niceResidual = 5;
    else niceResidual = 10;

    const step = niceResidual * magnitude;
    const maxScale = step * stepsY;

    const tickValues = Array.from({ length: stepsY + 1 }, (_, i) => maxScale - (step * i));

    return {
      points: pts,
      maxVal: maxScale,
      ticks: tickValues,
      totalIngresos: tIng,
      totalGastos: tGas,
      totalUtilidad: tUti,
    };
  }, [data]);

  const isSingleMonth = points.length === 1;

  // Rentabilidad Global acumulada
  const rentabilidadGlobalVal = totalIngresos > 0 ? ((totalUtilidad / totalIngresos) * 100).toFixed(1) : '0.0';
  const rentabilidadGlobalStr = String(rentabilidadGlobalVal).replace('.', ',');

  // Dimensiones Modo B (2+ meses)
  const svgWidth = 800;
  const svgHeight = 240;
  const padLeft = 80;
  const padRight = 35;
  const padTop = 32;
  const padBottom = 38;
  const drawW = svgWidth - padLeft - padRight;
  const drawH = svgHeight - padTop - padBottom;

  const stepsY = 4;
  const n = points.length;
  const groupSlotW = n > 0 ? drawW / n : drawW;
  const singleBarW = Math.max(Math.min(groupSlotW * 0.25, 36), 12);
  const barGap = Math.max(singleBarW * 0.2, 5);

  const polyPoints = useMemo(() => {
    return points.map((pt, i) => {
      const groupCenterX = padLeft + (i + 0.5) * groupSlotW;
      const yUtil = padTop + drawH - (Math.max(0, pt.utilidad) / maxVal) * drawH;
      return { x: groupCenterX, y: yUtil, val: pt.utilidad };
    });
  }, [points, maxVal, drawH, groupSlotW]);

  const linePathD = useMemo(() => {
    if (polyPoints.length <= 1) return '';
    return polyPoints.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = polyPoints[i - 1];
      const cx1 = prev.x + (p.x - prev.x) / 2;
      const cy1 = prev.y;
      const cx2 = prev.x + (p.x - prev.x) / 2;
      const cy2 = p.y;
      return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p.x} ${p.y}`;
    }, '');
  }, [polyPoints]);

  const maxValModoA = isSingleMonth ? Math.max(100, points[0].ingresos, points[0].gastos) : 100;

  return (
    <div className={`p-5 sm:p-6 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-5 font-sans ${className}`}>
      
      {/* ── 1. CABECERA CON 4 TARJETAS DE IGUAL ALTURA SIN TEXTOS SUELTOS ──────────────── */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-neutral-100 pb-4">
        
        {/* IZQUIERDA: TÍTULO Y SUBTÍTULO */}
        <div className="max-w-md">
          <h3 className="text-xs sm:text-sm font-black text-neutral-900 uppercase tracking-wider flex items-center space-x-2">
            <BarChart3 size={18} className="text-blue-600 shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-neutral-500 font-medium mt-0.5">
            {subtitle}
          </p>
        </div>

        {/* DERECHA: 4 TARJETAS CUANTITATIVAS UNIFORMES Y ALINEADAS EN FLEX-WRAP */}
        <div className="flex flex-wrap items-center gap-2.5 justify-start xl:justify-end shrink-0 w-full xl:w-auto">
          {/* Tarjeta 1: Total Ingresos */}
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center space-x-2.5 h-11">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <div>
              <span className="text-[9px] font-bold text-emerald-800 uppercase block leading-none">Total Ingresos</span>
              <span className="text-xs font-black text-emerald-700 font-mono mt-0.5 block">
                {moneda} {totalIngresos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Tarjeta 2: Total Gastos */}
          <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200/80 flex items-center space-x-2.5 h-11">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
            <div>
              <span className="text-[9px] font-bold text-rose-800 uppercase block leading-none">Total Gastos</span>
              <span className="text-xs font-black text-rose-700 font-mono mt-0.5 block">
                {moneda} {totalGastos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Tarjeta 3: Utilidad Neta */}
          <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center space-x-2.5 h-11">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
            <div>
              <span className="text-[9px] font-bold text-blue-900 uppercase block leading-none">Utilidad Neta</span>
              <span className={`text-xs font-black font-mono mt-0.5 block ${totalUtilidad >= 0 ? 'text-blue-700' : 'text-rose-700'}`}>
                {moneda} {totalUtilidad.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Tarjeta 4: Rentabilidad Operativa */}
          <div className="px-3 py-2 rounded-xl bg-purple-50 border border-purple-200/80 flex items-center space-x-2.5 h-11">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0" />
            <div>
              <span className="text-[9px] font-bold text-purple-900 uppercase block leading-none">Rentabilidad Operativa</span>
              <span className="text-xs font-extrabold text-purple-700 font-mono mt-0.5 block">
                {rentabilidadGlobalStr}%
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* ── 2. CONTENIDO SEGÚN LA CANTIDAD DE MESES (MODO A VS MODO B) ───────────────── */}

      {isSingleMonth ? (
        /* ── MODO A — UN SOLO MES: BLOQUE COMPARATIVO HORIZONTAL COMPACTO ──────────── */
        <div className="p-5 rounded-2xl bg-neutral-50/80 border border-neutral-200/80 space-y-4 animate-fade-in">
          
          {/* Cabecera del Mes */}
          <div className="flex items-center justify-between border-b border-neutral-200/60 pb-3">
            <div className="flex items-center space-x-2">
              <Calendar size={16} className="text-neutral-500" />
              <span className="text-xs font-black uppercase text-neutral-800 tracking-wider">
                Resumen Comparativo — {points[0].mes}
              </span>
            </div>
            <span className="text-[10px] font-bold text-neutral-500 bg-white px-2.5 py-1 rounded-lg border border-neutral-200/70 shadow-2xs">
              Período Único
            </span>
          </div>

          {/* Barras Horizontales Proporcionales */}
          <div className="space-y-3.5 pt-1">
            {/* Barra Ingresos */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-neutral-600 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                  Ingresos Totales
                </span>
                <span className="font-mono text-emerald-700 font-black">
                  {moneda} {points[0].ingresos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="w-full h-7 rounded-xl bg-neutral-200/70 overflow-hidden flex items-center p-1">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-700 shadow-2xs"
                  style={{ width: `${Math.max(4, (points[0].ingresos / maxValModoA) * 100)}%` }}
                />
              </div>
            </div>

            {/* Barra Gastos */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-neutral-600 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                  Gastos Operativos
                </span>
                <span className="font-mono text-rose-700 font-black">
                  {moneda} {points[0].gastos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="w-full h-7 rounded-xl bg-neutral-200/70 overflow-hidden flex items-center p-1">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-rose-500 to-rose-600 transition-all duration-700 shadow-2xs"
                  style={{ width: `${Math.max(4, (points[0].gastos / maxValModoA) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Resumen Neto & Rentabilidad abajo */}
          <div className="pt-3 border-t border-neutral-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200/70">
              <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">Resultado Neto:</span>
              <span className={`text-xs sm:text-sm font-black font-mono ${points[0].utilidad >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                {moneda} {points[0].utilidad.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200/70">
              <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">Rentabilidad Operativa:</span>
              <span className="text-xs sm:text-sm font-black font-mono text-purple-700">
                {points[0].margenPct}%
              </span>
            </div>
          </div>

          {/* Nota discreta */}
          <div className="pt-1 text-[11px] text-neutral-400 font-medium italic flex items-center space-x-1.5">
            <Info size={13} className="text-neutral-400 shrink-0" />
            <span>Se necesitan al menos dos meses de historial para ver la evolución comparativa.</span>
          </div>

        </div>
      ) : (
        /* ── MODO B — DOS O MÁS MESES: GRÁFICO SVG DE BARRAS VERTICALES ──────────────── */
        <>
          <div className="relative w-full select-none pt-1 h-60 sm:h-68">
            
            {/* Tooltip Flotante */}
            {hoveredIdx !== null && points[hoveredIdx] && (
              <div className="absolute top-0 right-2 bg-neutral-900/95 backdrop-blur-md text-white p-3 rounded-2xl text-xs shadow-2xl z-30 animate-fade-in border border-neutral-700 flex items-center gap-3 pointer-events-none whitespace-nowrap">
                <div>
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">
                    {points[hoveredIdx].mes}
                  </span>
                  <span className="text-xs font-black text-emerald-400 font-mono tracking-tight block mt-0.5">
                    {moneda} {points[hoveredIdx].ingresos.toLocaleString('es-BO', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="border-l border-neutral-700 pl-3 space-y-0.5">
                  <div className="flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                    <span className="text-[11px] text-neutral-300 font-medium">Gastos:</span>
                    <strong className="text-rose-400 font-mono font-bold">
                      {moneda} {points[hoveredIdx].gastos.toLocaleString('es-BO', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                    <span className="text-[11px] text-neutral-300 font-medium">Neto:</span>
                    <strong className={`font-mono font-bold ${points[hoveredIdx].utilidad >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                      {moneda} {points[hoveredIdx].utilidad.toLocaleString('es-BO', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>

                <div className="border-l border-neutral-700 pl-3">
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Margen</span>
                  <span className="text-xs font-black text-purple-300 font-mono block mt-0.5">
                    {points[hoveredIdx].margenPct}%
                  </span>
                </div>
              </div>
            )}

            <svg
              className="w-full h-full overflow-visible"
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="pnlIngresosGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="1" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="pnlGastosGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F43F5E" stopOpacity="1" />
                  <stop offset="100%" stopColor="#E11D48" stopOpacity="0.85" />
                </linearGradient>
              </defs>

              {/* Eje Y Limpio */}
              {ticks.map((val, i) => {
                const yPos = padTop + (i / stepsY) * drawH;
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      y1={yPos}
                      x2={svgWidth - padRight}
                      y2={yPos}
                      stroke="#F1F5F9"
                      strokeWidth="1.2"
                    />
                    <text
                      x={padLeft - 10}
                      y={yPos + 4}
                      textAnchor="end"
                      className="text-[11px] font-semibold fill-neutral-400 font-mono"
                    >
                      {formatCompactValue(val, moneda)}
                    </text>
                  </g>
                );
              })}

              {/* Barras Agrupadas */}
              {points.map((pt, i) => {
                const groupCenterX = padLeft + (i + 0.5) * groupSlotW;
                const isHovered = hoveredIdx === i;

                const totalGroupW = singleBarW * 2 + barGap;
                const xIngresos = groupCenterX - totalGroupW / 2;
                const xGastos = xIngresos + singleBarW + barGap;

                const hIngresos = Math.max(4, (pt.ingresos / maxVal) * drawH);
                const yIngresos = padTop + drawH - hIngresos;

                const hGastos = Math.max(4, (pt.gastos / maxVal) * drawH);
                const yGastos = padTop + drawH - hGastos;

                const showLabelOnBar = points.length <= 5;

                return (
                  <g
                    key={pt.id}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer transition-opacity duration-200"
                  >
                    {/* BARRA INGRESOS */}
                    <rect
                      x={xIngresos}
                      y={yIngresos}
                      width={singleBarW}
                      height={hIngresos}
                      rx="5"
                      fill="url(#pnlIngresosGrad)"
                      className="transition-all duration-300 hover:brightness-110"
                    />
                    {showLabelOnBar && (
                      <text
                        x={xIngresos + singleBarW / 2}
                        y={yIngresos - 6}
                        textAnchor="middle"
                        className="text-[10px] font-extrabold fill-emerald-700 font-mono"
                      >
                        {moneda} {pt.ingresos.toLocaleString('es-BO')}
                      </text>
                    )}

                    {/* BARRA GASTOS */}
                    <rect
                      x={xGastos}
                      y={yGastos}
                      width={singleBarW}
                      height={hGastos}
                      rx="5"
                      fill="url(#pnlGastosGrad)"
                      className="transition-all duration-300 hover:brightness-110"
                    />
                    {showLabelOnBar && (
                      <text
                        x={xGastos + singleBarW / 2}
                        y={yGastos - 6}
                        textAnchor="middle"
                        className="text-[10px] font-extrabold fill-rose-700 font-mono"
                      >
                        {moneda} {pt.gastos.toLocaleString('es-BO')}
                      </text>
                    )}

                    {/* Etiqueta Mes Eje X */}
                    <text
                      x={groupCenterX}
                      y={svgHeight - 12}
                      textAnchor="middle"
                      className={`text-[11px] font-bold ${isHovered ? 'fill-neutral-900 font-black' : 'fill-neutral-500'}`}
                    >
                      {pt.mes}
                    </text>
                  </g>
                );
              })}

              {/* Línea de Utilidad Neta */}
              {polyPoints.length > 1 && (
                <path
                  d={linePathD}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-xs"
                />
              )}

              {/* Puntos de la línea */}
              {polyPoints.length > 1 && polyPoints.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === i ? 6 : 4}
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ))}
            </svg>

          </div>

          {/* ── 3. DESGLOSE NUMÉRICO POR MES (DETALLE CONTABLE: SOLO EN MODO B 2+ MESES) ──── */}
          <div className="pt-3 border-t border-neutral-100">
            <span className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider block mb-2.5">
              Desglose Numérico por Mes (Detalle Contable)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-2.5">
              {points.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                    hoveredIdx === idx
                      ? 'bg-blue-50/90 border-blue-300 shadow-sm ring-1 ring-blue-300'
                      : 'bg-neutral-50/80 border-neutral-200/80 hover:bg-white hover:border-neutral-300'
                  }`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <span className="text-[10px] font-black text-neutral-600 uppercase block tracking-wider">
                    {m.mes}
                  </span>

                  <div className="mt-1.5 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] text-neutral-400 font-semibold">Ing:</span>
                      <span className="text-emerald-600 font-bold font-mono">
                        {moneda} {m.ingresos.toLocaleString('es-BO')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] text-neutral-400 font-semibold">Gas:</span>
                      <span className="text-rose-600 font-bold font-mono">
                        {moneda} {m.gastos.toLocaleString('es-BO')}
                      </span>
                    </div>
                  </div>

                  <div className={`mt-2 pt-1.5 border-t border-neutral-200/80 flex items-center justify-between text-[11px] font-mono font-black ${
                    m.utilidad >= 0 ? 'text-blue-600' : 'text-rose-600'
                  }`}>
                    <span className="text-[9px] text-neutral-400 font-bold uppercase">Neto:</span>
                    <span>{moneda} {m.utilidad.toLocaleString('es-BO')}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

    </div>
  );
};

export default EvolucionPerdidasGananciasChart;
