import React, { useState, useMemo } from 'react';
import { TrendingUp, BarChart2 } from 'lucide-react';

/**
 * Componente: EvolucionVentasBarChart
 * 
 * Gráfico de barras verticales ultra-premium e interactivo estilo SaaS/ERP financiero:
 * - Color azul moderno principal (#3B82F6 / #2563EB) con gradiente vertical sutil.
 * - Barras de presencia destacada (más anchas con bordes superiores redondeados rx=6).
 * - Excelente aprovechamiento del espacio vertical (75-80% dedicado a la gráfica).
 * - Indicadores superiores compactos (Total Acumulado, Promedio Diario, Mejor Día).
 * - Eje Y dinámico compacto y Eje X con fechas limpias.
 * - Línea horizontal sutil de promedio del período en azul claro.
 * - Interacción hover con atenuación de barras circundantes y tooltip oscuro flotante.
 */

// Helper para formatear fechas limpias (ej. "2026-08-14" -> "14 Ago", "14" -> "Día 14", "14 Ago" -> "14 Ago")
const formatFechaLimpia = (label) => {
  if (!label) return '';
  const str = String(label).trim();
  
  // Formato YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parts = str.split('-');
    const day = parseInt(parts[2], 10);
    const monthIdx = parseInt(parts[1], 10) - 1;
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${day < 10 ? '0' + day : day} ${meses[monthIdx] || ''}`;
  }

  // Si ya es "14 Ago" o "Lun" o "08:00"
  return str;
};

// Helper para formatear Eje Y compacto (ej. 40000 -> Bs 40K, 850 -> Bs 850)
const formatCompactValue = (val, isAmount) => {
  if (val === 0) return isAmount ? 'Bs 0' : '0';
  if (val >= 1000000) return isAmount ? `Bs ${(val / 1000000).toFixed(1)}M` : `${(val / 1000000).toFixed(1)}M`;
  if (val >= 1000) return isAmount ? `Bs ${Math.round(val / 1000)}K` : `${Math.round(val / 1000)}K`;
  return isAmount ? `Bs ${Math.round(val)}` : `${Math.round(val)}`;
};

const EvolucionVentasBarChart = ({
  data = [],
  granularidadLabel = 'Evolución de ventas por día',
  moneda = 'Bs',
  className = '',
}) => {
  const [metricMode, setMetricMode] = useState('amount'); // 'amount' | 'tx'
  const [hoveredIdx, setHoveredIdx] = useState(null);

  // 1. Normalizar y calcular datos reales
  const { points, totalVal, avgVal, bestDay, maxVal } = useMemo(() => {
    if (!data || data.length === 0) {
      return { points: [], totalVal: 0, avgVal: 0, bestDay: null, maxVal: 1 };
    }

    const pts = data.map((pt, i) => {
      const amount = pt.amount ?? pt.monto ?? pt.revenue ?? 0;
      const tx = pt.tx ?? pt.ventas ?? pt.sales ?? 0;
      const cleanLabel = formatFechaLimpia(pt.label ?? pt.hour ?? `Día ${i + 1}`);
      const val = metricMode === 'amount' ? amount : tx;

      return {
        id: i,
        rawLabel: pt.label,
        cleanLabel,
        amount,
        tx,
        val,
      };
    });

    const total = pts.reduce((sum, p) => sum + p.val, 0);
    const avg = pts.length > 0 ? total / pts.length : 0;
    const max = Math.max(...pts.map((p) => p.val), 1);

    let best = pts[0] || null;
    pts.forEach((p) => {
      if (p.val > (best?.val ?? -1)) {
        best = p;
      }
    });

    return { points: pts, totalVal: total, avgVal: avg, bestDay: best, maxVal: max };
  }, [data, metricMode]);

  // Dimensiones SVG con mayor altura vertical (280px)
  const svgWidth = 720;
  const svgHeight = 275;
  const padLeft = 65;
  const padRight = 35;
  const padTop = 20;
  const padBottom = 35;
  const drawW = svgWidth - padLeft - padRight;
  const drawH = svgHeight - padTop - padBottom;

  // Cálculo Eje Y (4 divisiones)
  const stepsY = 4;
  const yAxisValues = Array.from({ length: stepsY + 1 }, (_, i) => {
    return (maxVal / stepsY) * (stepsY - i);
  });

  // Cálculo Posición Línea de Promedio Y
  const yAvgPos = padTop + drawH - (avgVal / maxVal) * drawH;

  // Cálculo de Barras Más Anchas y Protagonistas
  const n = points.length;
  const slotW = n > 0 ? drawW / n : drawW;
  // Ancho generoso de barra (hasta 48px para 3-5 datos)
  const barWidth = Math.max(Math.min(slotW * 0.72, 48), 10);

  return (
    <div className={`p-5 sm:p-6 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-3 font-sans ${className}`}>
      
      {/* ── 1. ENCABEZADO + SELECTOR PILL AZUL ──────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-neutral-900 tracking-tight flex items-center space-x-2">
            <BarChart2 size={18} className="text-blue-600 shrink-0" />
            <span>{granularidadLabel}</span>
          </h3>
          <p className="text-xs text-neutral-500 font-medium mt-0.5">
            Comportamiento del volumen transaccional en el período · {points.length} {points.length === 1 ? 'día' : 'días'}
          </p>
        </div>

        {/* Selector Pill Azul Moderno (#3B82F6 / #2563EB) */}
        <div className="inline-flex items-center p-1 bg-neutral-100/90 rounded-xl border border-neutral-200/70 self-start sm:self-auto shrink-0 shadow-2xs">
          <button
            type="button"
            onClick={() => setMetricMode('amount')}
            className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap ${
              metricMode === 'amount'
                ? 'bg-blue-600 text-white shadow-2xs font-extrabold'
                : 'text-neutral-500 hover:text-neutral-900 font-bold'
            }`}
          >
            Bs monto
          </button>
          <button
            type="button"
            onClick={() => setMetricMode('tx')}
            className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap ${
              metricMode === 'tx'
                ? 'bg-blue-600 text-white shadow-2xs font-extrabold'
                : 'text-neutral-500 hover:text-neutral-900 font-bold'
            }`}
          >
            Cantidad de ventas
          </button>
        </div>
      </div>

      {/* ── 2. INDICADORES SUPERIORES COMPACTOS (TOTAL, PROMEDIO, MEJOR DÍA) ─────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 py-0.5">
        {/* TOTAL */}
        <div className="px-3.5 py-1.5 rounded-xl bg-neutral-50/80 border border-neutral-100 flex items-center justify-between">
          <div>
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-neutral-400 block">Total Acumulado</span>
            <span className="text-xs sm:text-sm font-black text-neutral-900 font-mono tracking-tight block">
              {metricMode === 'amount'
                ? `${moneda} ${totalVal.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : `${totalVal.toLocaleString()} ventas`}
            </span>
          </div>
        </div>

        {/* PROMEDIO DIARIO */}
        <div className="px-3.5 py-1.5 rounded-xl bg-neutral-50/80 border border-neutral-100 flex items-center justify-between">
          <div>
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-neutral-400 block">Promedio Diario</span>
            <span className="text-xs sm:text-sm font-black text-neutral-900 font-mono tracking-tight block">
              {metricMode === 'amount'
                ? `${moneda} ${avgVal.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : `${avgVal.toFixed(1)} ventas/día`}
            </span>
          </div>
        </div>

        {/* MEJOR DÍA */}
        <div className="px-3.5 py-1.5 rounded-xl bg-neutral-50/80 border border-neutral-100 flex items-center justify-between">
          <div className="min-w-0 w-full">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-neutral-400 block">Mejor Día</span>
            <span className="text-xs sm:text-sm font-black text-blue-600 font-mono tracking-tight block truncate" title={bestDay ? `${bestDay.cleanLabel} · ${metricMode === 'amount' ? `${moneda} ${bestDay.amount.toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : `${bestDay.tx} ${bestDay.tx === 1 ? 'venta' : 'ventas'}`}` : ''}>
              {bestDay
                ? `${bestDay.cleanLabel} · ${metricMode === 'amount' ? `${moneda} ${bestDay.amount.toLocaleString('es-BO', { maximumFractionDigits: 0 })}` : `${bestDay.tx} ${bestDay.tx === 1 ? 'venta' : 'ventas'}`}`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. ÁREA DEL GRÁFICO SVG AMPLIADA Y PROTAGONISTA (75-80% ESPACIO VERTICAL) ── */}
      <div className="relative h-72 sm:h-80 w-full select-none pt-1">
        
        {/* TOOLTIP INTERACTIVO FLOTANTE PREMIUM */}
        {hoveredIdx !== null && points[hoveredIdx] && (
          <div className="absolute top-1 right-2 bg-neutral-900 text-white px-4 py-2.5 rounded-2xl text-xs shadow-2xl z-30 animate-fade-in border border-neutral-700 flex items-center space-x-3 pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs bg-blue-500" />
            <div>
              <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">
                {points[hoveredIdx].cleanLabel}
              </span>
              <span className="text-sm font-black text-blue-400 font-mono tracking-tight block mt-0.5">
                {moneda} {points[hoveredIdx].amount.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[11px] text-neutral-300 font-medium block">
                {points[hoveredIdx].tx} {points[hoveredIdx].tx === 1 ? 'venta' : 'ventas'}
              </span>
            </div>
          </div>
        )}

        {/* SIN DATOS */}
        {points.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-400">
            <TrendingUp size={32} className="mb-2 opacity-30" />
            <p className="text-xs font-medium">Sin datos registrados en el período seleccionado</p>
          </div>
        ) : (
          <svg
            className="w-full h-full overflow-visible"
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            preserveAspectRatio="none"
          >
            <defs>
              {/* Gradiente Azul Moderno (#3B82F6 -> #60A5FA con opacidad) */}
              <linearGradient id="barGradModernBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B82F6" stopOpacity="1" />
                <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.30" />
              </linearGradient>

              {/* Gradiente Azul Hover Resaltado (#2563EB) */}
              <linearGradient id="barGradModernBlueHover" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="1" />
                <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.70" />
              </linearGradient>

              {/* Sombra suave para la barra sobrevolada */}
              <filter id="barShadowBlue" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#1E40AF" floodOpacity="0.20" />
              </filter>
            </defs>

            {/* ── EJE Y (LÍNEAS DE GRID HORIZONTALES SUTILES) ─────────────────── */}
            {yAxisValues.map((val, i) => {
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
                    {formatCompactValue(val, metricMode === 'amount')}
                  </text>
                </g>
              );
            })}

            {/* ── LÍNEA DE REFERENCIA DE PROMEDIO DEL PERÍODO (AZUL CLARO ELEGANTE) ─ */}
            {avgVal > 0 && yAvgPos >= padTop && yAvgPos <= padTop + drawH && (
              <g className="transition-all duration-500">
                <line
                  x1={padLeft}
                  y1={yAvgPos}
                  x2={svgWidth - padRight}
                  y2={yAvgPos}
                  stroke="#60A5FA"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.85"
                />
                <text
                  x={svgWidth - padRight + 4}
                  y={yAvgPos + 3}
                  className="text-[9px] font-black fill-blue-500 font-mono uppercase tracking-wider"
                >
                  PROMEDIO
                </text>
              </g>
            )}

            {/* ── RENDER DE BARRAS VERTICALES AZULES PROTAGONISTAS ────────────── */}
            {points.map((pt, i) => {
              const xCenter = padLeft + (i + 0.5) * slotW;
              const xBar = xCenter - barWidth / 2;
              const barH = (pt.val / maxVal) * drawH;
              const yBar = padTop + drawH - barH;
              const isHovered = hoveredIdx === i;
              const isDimmed = hoveredIdx !== null && !isHovered;

              const gradFill = isHovered ? 'url(#barGradModernBlueHover)' : 'url(#barGradModernBlue)';

              // Eje X: Determinar qué etiquetas mostrar si hay muchos días
              const maxLabels = 10;
              const stepLabel = Math.ceil(n / maxLabels);
              const showXLabel = n <= maxLabels || i % stepLabel === 0 || i === n - 1;

              return (
                <g
                  key={pt.id}
                  className="cursor-pointer transition-opacity duration-300"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* Línea guía vertical al hacer hover */}
                  {isHovered && (
                    <line
                      x1={xCenter}
                      y1={padTop}
                      x2={xCenter}
                      y2={padTop + drawH}
                      stroke="#93C5FD"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  )}

                  {/* Barra Vertical SVG con bordes superiores redondeados rx=6 */}
                  <rect
                    x={xBar}
                    y={yBar}
                    width={barWidth}
                    height={Math.max(barH, 4)}
                    rx="6"
                    ry="6"
                    fill={gradFill}
                    stroke={isHovered ? '#1D4ED8' : 'none'}
                    strokeWidth={isHovered ? 1.5 : 0}
                    filter={isHovered ? 'url(#barShadowBlue)' : 'none'}
                    opacity={isDimmed ? 0.35 : 1}
                    className="transition-all duration-300 ease-out"
                  />

                  {/* EJE X: FECHA LIMPIA */}
                  {showXLabel && (
                    <text
                      x={xCenter}
                      y={svgHeight - 10}
                      textAnchor="middle"
                      className={`text-[10px] sm:text-[11px] font-bold transition-colors ${
                        isHovered ? 'fill-blue-600 font-black' : 'fill-neutral-400'
                      }`}
                    >
                      {pt.cleanLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>

    </div>
  );
};

export default EvolucionVentasBarChart;
