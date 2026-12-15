import React, { useState, useMemo } from 'react';
import { TrendingUp, Calendar, Info, ShoppingCart, CalendarRange, Award, BarChart3 } from 'lucide-react';

/**
 * Componente: ComparativaIngresosMesBarChart
 * 
 * Visualización Gráfica Adaptable y Proporcionada de Ingresos:
 * - Diseño ejecutivo 2-columnas (Gráfico + Panel de Desglose Analítico).
 * - Formato amigable de fechas en eje X (ej. "01 Ago", "12 Ago", "Ene '26") para evitar cadenas YYYY-MM-DD deformadas.
 * - Proporciones vectoriales naturales sin distorsión horizontal.
 * - Desglose de Ventas vs Alquileres con porcentajes reales y métricas clave (pico y promedio).
 */

const formatCompactValue = (val, moneda = 'Bs') => {
  if (val === 0) return `${moneda} 0`;
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1000000) return `${sign}${moneda} ${(abs / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${sign}${moneda} ${Math.round(abs / 1000)}K`;
  return `${sign}${moneda} ${Math.round(abs)}`;
};

const formatCurrency = (val, moneda = 'Bs') => {
  return `${moneda} ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatPeriodLabel = (str) => {
  if (!str) return '';
  const strVal = String(str).trim();

  // YYYY-MM-DD -> DD Mes (ej: 01 Ago)
  const matchDay = strVal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (matchDay) {
    const [, , m, d] = matchDay;
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthName = months[parseInt(m, 10) - 1] || m;
    return `${d} ${monthName}`;
  }

  // YYYY-MM -> Mes 'AA (ej: Ago '26)
  const matchMonth = strVal.match(/^(\d{4})-(\d{2})$/);
  if (matchMonth) {
    const [, y, m] = matchMonth;
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthName = months[parseInt(m, 10) - 1] || m;
    return `${monthName} '${y.slice(2)}`;
  }

  return strVal;
};

const ComparativaIngresosMesBarChart = ({
  data = [],
  title = "COMPARATIVA DE INGRESOS POR MES (ESTE AÑO VS AÑO PASADO)",
  subtitle = "Desglose comparativo de Ventas Directas y Alquiler de Vestimenta por período.",
  moneda = "Bs",
  className = "",
}) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  // 1. Normalizar y calcular valores máximos, totales y variaciones
  const { points, maxVal, ticks, hasAnioAnteriorData, summary } = useMemo(() => {
    let raw = Array.isArray(data) ? data : [];

    const parseVentas = (item) => {
      if (item.ventas !== undefined && item.ventas !== null) return Number(item.ventas);
      if (item.monto_ventas !== undefined && item.monto_ventas !== null) return Number(item.monto_ventas);
      if (item.ventas_monto !== undefined && item.ventas_monto !== null) return Number(item.ventas_monto);
      if (item.sales !== undefined && item.sales !== null) return Number(item.sales);
      if (item.amount_ventas !== undefined && item.amount_ventas !== null) return Number(item.amount_ventas);
      return 0;
    };

    const parseAlquileres = (item) => {
      if (item.alquileres !== undefined && item.alquileres !== null) return Number(item.alquileres);
      if (item.monto_alquileres !== undefined && item.monto_alquileres !== null) return Number(item.monto_alquileres);
      if (item.alquileres_monto !== undefined && item.alquileres_monto !== null) return Number(item.alquileres_monto);
      if (item.rentals !== undefined && item.rentals !== null) return Number(item.rentals);
      if (item.amount_alquileres !== undefined && item.amount_alquileres !== null) return Number(item.amount_alquileres);
      return 0;
    };

    const parseAnterior = (item) => {
      if (item.total_anio_anterior !== undefined && item.total_anio_anterior !== null) return Number(item.total_anio_anterior);
      if (item.anio_anterior !== undefined && item.anio_anterior !== null) return Number(item.anio_anterior);
      if (item.monto_anterior !== undefined && item.monto_anterior !== null) return Number(item.monto_anterior);
      if (item.total_prev_year !== undefined && item.total_prev_year !== null) return Number(item.total_prev_year);
      if (item.prev_year !== undefined && item.prev_year !== null) return Number(item.prev_year);
      if (item.anterior !== undefined && item.anterior !== null) return Number(item.anterior);
      return 0;
    };

    let hasPrevData = false;
    let sumVentas = 0;
    let sumAlquileres = 0;
    let peakItem = null;

    let pts = raw.map((item, i) => {
      let ventas = parseVentas(item);
      let alquileres = parseAlquileres(item);
      const totalActual = ventas + alquileres;
      let totalAnioAnterior = parseAnterior(item);
      if (totalAnioAnterior > 0) hasPrevData = true;

      sumVentas += ventas;
      sumAlquileres += alquileres;

      const rawLabel = item.mes || item.label || item.month || item.nombre || `Período ${i + 1}`;
      const formattedLabel = formatPeriodLabel(rawLabel);

      if (!peakItem || totalActual > peakItem.totalActual) {
        peakItem = { label: formattedLabel, totalActual };
      }

      let variacionPct = null;
      if (totalAnioAnterior > 0) {
        variacionPct = ((totalActual - totalAnioAnterior) / totalAnioAnterior) * 100;
      }

      return {
        id: i,
        rawLabel,
        mes: formattedLabel,
        ventas,
        alquileres,
        totalActual,
        totalAnioAnterior,
        variacionPct,
      };
    });

    const totalGeneral = sumVentas + sumAlquileres;
    const ventasPct = totalGeneral > 0 ? (sumVentas / totalGeneral) * 100 : 0;
    const alquileresPct = totalGeneral > 0 ? (sumAlquileres / totalGeneral) * 100 : 0;
    const avgPerPoint = pts.length > 0 ? totalGeneral / pts.length : 0;

    const rawMax = Math.max(
      100,
      ...pts.map((p) => Math.max(p.totalActual, p.totalAnioAnterior))
    );

    // Escala Y limpia (4 divisiones uniformes con 15% headroom)
    const targetMax = rawMax * 1.15;
    const stepsY = 4;
    const rawStep = targetMax / stepsY;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawStep))));
    const residual = rawStep / magnitude;

    let niceResidual;
    if (residual <= 1) niceResidual = 1;
    else if (residual <= 1.5) niceResidual = 1.5;
    else if (residual <= 2) niceResidual = 2;
    else if (residual <= 2.5) niceResidual = 2.5;
    else if (residual <= 5) niceResidual = 5;
    else if (residual <= 7.5) niceResidual = 7.5;
    else niceResidual = 10;

    const step = niceResidual * magnitude;
    const maxScale = step * stepsY;

    const tickValues = Array.from({ length: stepsY + 1 }, (_, i) => maxScale - (step * i));

    return { 
      points: pts, 
      maxVal: maxScale,
      ticks: tickValues,
      hasAnioAnteriorData: hasPrevData,
      summary: {
        totalVentas: sumVentas,
        totalAlquileres: sumAlquileres,
        totalGeneral,
        ventasPct,
        alquileresPct,
        peakItem,
        avgPerPoint,
      }
    };
  }, [data]);

  const isSingleMonth = points.length === 1;

  // Dimensiones vectoriales proporcionales
  const svgWidth = 620;
  const svgHeight = 220;
  const padLeft = 60;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const drawW = svgWidth - padLeft - padRight;
  const drawH = svgHeight - padTop - padBottom;
  const stepsY = 4;

  const n = points.length;
  const groupSlotW = n > 0 ? drawW / n : drawW;
  const singleBarW = Math.max(Math.min(groupSlotW * 0.38, 28), 10);
  const barGap = Math.max(singleBarW * 0.18, 3);

  return (
    <div className={`p-5 sm:p-6 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-5 font-sans ${className}`}>
      
      {/* ── 1. ENCABEZADO Y LEYENDA TIPO DASHBOARD POS ───────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-neutral-100 pb-3.5">
        <div>
          <h3 className="text-xs sm:text-sm font-black text-neutral-900 uppercase tracking-wider flex items-center space-x-2">
            <BarChart3 size={18} className="text-[#E31E24] shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-neutral-500 font-medium mt-0.5">
            {subtitle}
          </p>
        </div>

        {/* Leyenda Inteligente de Colores */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold shrink-0">
          <div className="flex items-center space-x-1.5 bg-blue-50/80 px-2.5 py-1 rounded-lg border border-blue-100/60">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block shadow-2xs" />
            <span className="text-blue-900 text-[11px]">Ventas</span>
          </div>
          <div className="flex items-center space-x-1.5 bg-purple-50/80 px-2.5 py-1 rounded-lg border border-purple-100/60">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600 inline-block shadow-2xs" />
            <span className="text-purple-900 text-[11px]">Alquileres</span>
          </div>
          {hasAnioAnteriorData && (
            <div className="flex items-center space-x-1.5 bg-neutral-100 px-2.5 py-1 rounded-lg border border-neutral-200">
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 inline-block shadow-2xs" />
              <span className="text-neutral-600 text-[11px]">Año Pasado</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. ESTRUCTURA 2-COLUMNAS PROPORCIONADA (GRÁFICO + PANEL ANALÍTICO) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        
        {/* COLUMNA IZQUIERDA: GRÁFICO SVG VECTORIAL (8 DE 12 COLS EN DESKTOP) */}
        <div className="lg:col-span-8 bg-neutral-50/50 rounded-2xl p-3 sm:p-4 border border-neutral-100">
          
          {points.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-neutral-400 space-y-2">
              <Calendar size={28} className="text-neutral-300" />
              <p className="text-xs font-semibold">Sin registros comerciales en el período</p>
            </div>
          ) : isSingleMonth ? (
            /* Modo 1 solo período */
            <div className="space-y-4 py-2 px-1 animate-fade-in">
              <div className="flex items-center justify-between border-b border-neutral-200/60 pb-2">
                <span className="text-xs font-bold text-neutral-700">{points[0].mes}</span>
                <span className="text-xs font-mono font-black text-neutral-900 bg-white px-2.5 py-1 rounded-lg border border-neutral-200">
                  Total: {formatCurrency(points[0].totalActual, moneda)}
                </span>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-bold text-neutral-600 mb-1">
                    <span>Ventas Directas</span>
                    <span className="font-mono text-blue-600">{formatCurrency(points[0].ventas, moneda)}</span>
                  </div>
                  <div className="w-full h-5 bg-neutral-200/80 rounded-lg overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-lg transition-all duration-500"
                      style={{ width: `${Math.max(4, (points[0].ventas / (points[0].totalActual || 1)) * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold text-neutral-600 mb-1">
                    <span>Alquileres</span>
                    <span className="font-mono text-purple-600">{formatCurrency(points[0].alquileres, moneda)}</span>
                  </div>
                  <div className="w-full h-5 bg-neutral-200/80 rounded-lg overflow-hidden">
                    <div
                      className="h-full bg-purple-600 rounded-lg transition-all duration-500"
                      style={{ width: `${Math.max(4, (points[0].alquileres / (points[0].totalActual || 1)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Modo Multimes Vectorial Nítido */
            <div className="relative w-full select-none">
              
              {/* Tooltip flotante interactivo */}
              {hoveredIdx !== null && points[hoveredIdx] && (
                <div className="absolute top-1 right-2 bg-neutral-900/95 backdrop-blur-md text-white p-2.5 rounded-xl text-xs shadow-2xl z-30 animate-fade-in border border-neutral-700/90 flex items-center gap-3 pointer-events-none">
                  <div>
                    <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">
                      {points[hoveredIdx].mes}
                    </span>
                    <span className="text-xs font-black text-white font-mono block mt-0.5">
                      {formatCurrency(points[hoveredIdx].totalActual, moneda)}
                    </span>
                  </div>
                  <div className="border-l border-neutral-700 pl-2.5 space-y-0.5 text-[11px]">
                    <div className="flex items-center space-x-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                      <span className="text-neutral-300 font-medium">Ventas:</span>
                      <strong className="text-blue-400 font-mono font-bold">
                        {formatCurrency(points[hoveredIdx].ventas, moneda)}
                      </strong>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
                      <span className="text-neutral-300 font-medium">Alquileres:</span>
                      <strong className="text-purple-400 font-mono font-bold">
                        {formatCurrency(points[hoveredIdx].alquileres, moneda)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              <svg
                className="w-full h-56 sm:h-60 overflow-visible"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              >
                {/* EJE Y (Líneas horizontales) */}
                {ticks.map((val, i) => {
                  const yPos = padTop + (i / stepsY) * drawH;
                  return (
                    <g key={i}>
                      <line
                        x1={padLeft}
                        y1={yPos}
                        x2={svgWidth - padRight}
                        y2={yPos}
                        stroke="#E2E8F0"
                        strokeDasharray={i === stepsY ? 'none' : '3 3'}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={yPos + 4}
                        textAnchor="end"
                        className="text-[10px] font-semibold fill-neutral-400 font-mono"
                      >
                        {formatCompactValue(val, moneda)}
                      </text>
                    </g>
                  );
                })}

                {/* BARRAS APILADAS Y AGRUPADAS */}
                {points.map((pt, i) => {
                  const groupCenterX = padLeft + (i + 0.5) * groupSlotW;
                  const isHovered = hoveredIdx === i;
                  const isDimmed = hoveredIdx !== null && !isHovered;

                  const totalGroupW = pt.totalAnioAnterior > 0 ? (singleBarW * 2 + barGap) : singleBarW;
                  const xBarActual = pt.totalAnioAnterior > 0 ? groupCenterX - totalGroupW / 2 : groupCenterX - singleBarW / 2;
                  const xBarAnterior = xBarActual + singleBarW + barGap;

                  // 1. Barra Año Anterior
                  const hAnterior = (pt.totalAnioAnterior / maxVal) * drawH;
                  const yAnterior = padTop + drawH - hAnterior;

                  // 2. Barra Año Actual (Apilada)
                  const hAlquileres = (pt.alquileres / maxVal) * drawH;
                  const hVentas = (pt.ventas / maxVal) * drawH;
                  const hTotalActual = hAlquileres + hVentas;

                  const yAlquileres = padTop + drawH - hAlquileres;
                  const yVentas = padTop + drawH - hTotalActual;

                  return (
                    <g
                      key={pt.id}
                      className="cursor-pointer transition-opacity duration-200"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      {/* Guía vertical en hover */}
                      {isHovered && (
                        <rect
                          x={groupCenterX - groupSlotW / 2 + 2}
                          y={padTop}
                          width={groupSlotW - 4}
                          height={drawH}
                          fill="#3B82F6"
                          fillOpacity="0.06"
                          rx="6"
                        />
                      )}

                      {/* Barra Año Anterior (Gris) */}
                      {pt.totalAnioAnterior > 0 && (
                        <rect
                          x={xBarAnterior}
                          y={yAnterior}
                          width={singleBarW}
                          height={Math.max(hAnterior, 3)}
                          rx="4"
                          ry="4"
                          fill={isHovered ? '#94A3B8' : '#CBD5E1'}
                          opacity={isDimmed ? 0.35 : 0.85}
                        />
                      )}

                      {/* Barra Año Actual (Alquileres + Ventas) */}
                      {hTotalActual > 0 && (
                        <g opacity={isDimmed ? 0.35 : 1}>
                          {/* Alquileres (Morado) */}
                          {hAlquileres > 0 && (
                            <rect
                              x={xBarActual}
                              y={yAlquileres}
                              width={singleBarW}
                              height={Math.max(hAlquileres, 3)}
                              rx={hVentas > 0 ? 0 : 4}
                              ry={hVentas > 0 ? 0 : 4}
                              fill={isHovered ? '#7C3AED' : '#8B5CF6'}
                            />
                          )}

                          {/* Ventas (Azul) */}
                          {hVentas > 0 && (
                            <rect
                              x={xBarActual}
                              y={yVentas}
                              width={singleBarW}
                              height={Math.max(hVentas, 3)}
                              rx="4"
                              ry="4"
                              fill={isHovered ? '#1D4ED8' : '#3B82F6'}
                            />
                          )}
                        </g>
                      )}

                      {/* EJE X: Etiqueta limpia del período */}
                      <text
                        x={groupCenterX}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        className={`text-[10px] font-semibold transition-colors ${
                          isHovered ? 'fill-blue-600 font-extrabold' : 'fill-neutral-500'
                        }`}
                      >
                        {pt.mes}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: PANEL ANALÍTICO EJECUTIVO (4 DE 12 COLS EN DESKTOP) */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3 h-full">
          
          {/* Card 1: Ventas Directas vs Alquileres */}
          <div className="p-4 rounded-2xl bg-neutral-50/80 border border-neutral-100 space-y-3">
            <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider block">
              Distribución de Ingresos
            </span>

            {/* Ventas Directas Metric */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-700 flex items-center gap-1.5">
                  <ShoppingCart size={13} className="text-blue-600" />
                  Ventas Directas
                </span>
                <span className="font-extrabold text-blue-700 font-mono">
                  {summary.ventasPct.toFixed(0)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500">
                <span>{formatCurrency(summary.totalVentas, moneda)}</span>
              </div>
              <div className="w-full h-2 bg-neutral-200/80 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-500"
                  style={{ width: `${summary.ventasPct}%` }}
                />
              </div>
            </div>

            {/* Alquileres Metric */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-700 flex items-center gap-1.5">
                  <CalendarRange size={13} className="text-purple-600" />
                  Alquileres
                </span>
                <span className="font-extrabold text-purple-700 font-mono">
                  {summary.alquileresPct.toFixed(0)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500">
                <span>{formatCurrency(summary.totalAlquileres, moneda)}</span>
              </div>
              <div className="w-full h-2 bg-neutral-200/80 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-600 rounded-full transition-all duration-500"
                  style={{ width: `${summary.alquileresPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card 2: Estadísticas Clave */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-neutral-50/80 border border-neutral-100">
              <div className="flex items-center space-x-1 text-neutral-400 mb-1">
                <Award size={13} className="text-amber-500" />
                <span className="text-[9px] font-extrabold uppercase tracking-wider">Período Pico</span>
              </div>
              <span className="text-xs font-black text-neutral-900 block truncate">
                {summary.peakItem?.label || 'N/A'}
              </span>
              <span className="text-[10px] font-bold text-emerald-600 font-mono block">
                {summary.peakItem ? formatCompactValue(summary.peakItem.totalActual, moneda) : '0'}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-50/80 border border-neutral-100">
              <div className="flex items-center space-x-1 text-neutral-400 mb-1">
                <TrendingUp size={13} className="text-blue-500" />
                <span className="text-[9px] font-extrabold uppercase tracking-wider">Promedio</span>
              </div>
              <span className="text-xs font-black text-neutral-900 block font-mono">
                {formatCompactValue(summary.avgPerPoint, moneda)}
              </span>
              <span className="text-[9px] text-neutral-400 font-medium block">por período</span>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};

export default ComparativaIngresosMesBarChart;
