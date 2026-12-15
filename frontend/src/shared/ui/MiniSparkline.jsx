import React, { useState, useRef } from 'react';

/**
 * MiniSparkline — Micro-gráfico interactivo de línea con datos reales.
 *
 * Características:
 * - Trazo continuo y nítido de 1.8px (curva Bezier que conserva la tendencia real).
 * - Marcador/punto visible en el último punto (valor actual).
 * - Tooltip interactivo flotante al pasar el cursor (hover) mostrando fecha y valor.
 * - Color semántico basado en la tendencia real (verde = positivo, rojo = negativo, neutro).
 * - Cursor de seguimiento vertical al hacer hover.
 *
 * @param {Array<number|Object>} data - Serie de datos reales ({ date, label, value } o números)
 * @param {'positive'|'negative'|'neutral'|'emerald'|'rose'|'brand'|'blue'|'amber'|'red'} trend - Tendencia/color
 * @param {number} height - Altura del gráfico en px (default: 44)
 * @param {number} strokeWidth - Grosor de la línea (default: 1.8)
 * @param {function} formatValue - Formateador para el tooltip (ej. (val) => `Bs ${val.toFixed(2)}`)
 * @param {string} className - Clases CSS adicionales
 */
export const MiniSparkline = ({
  data = [],
  trend = 'neutral',
  color = null,
  height = 44,
  strokeWidth = 1.8,
  formatValue = null,
  className = '',
}) => {
  const [hoverIndex, setHoverIndex] = useState(null);
  const containerRef = useRef(null);

  // Paleta de colores distintivos por métrica / tendencia
  const colorMap = {
    positive: '#10b981', // Verde esmeralda
    emerald:  '#10b981',
    green:    '#10b981',
    negative: '#ef4444', // Rojo
    rose:     '#f43f5e',
    red:      '#ef4444',
    brand:    '#E31E27',
    blue:     '#3b82f6', // Azul eléctrico
    indigo:   '#6366f1',
    purple:   '#8b5cf6', // Púrpura / violeta
    violet:   '#8b5cf6',
    amber:    '#f59e0b', // Ámbar / naranja cálido
    orange:   '#f97316',
    cyan:     '#06b6d4', // Cian brillante
    teal:     '#14b8a6', // Turquesa
    pink:     '#ec4899',
    neutral:  '#9ca3af', // Gris sobrio
  };

  const strokeColor = colorMap[color] || (color?.startsWith('#') ? color : null) || colorMap[trend] || (trend === true ? colorMap.positive : trend === false ? colorMap.negative : colorMap.neutral);

  // Formato del valor mostrado en el tooltip
  const renderFormattedVal = (val) => {
    if (typeof formatValue === 'function') {
      return formatValue(val);
    }
    return typeof val === 'number' ? val.toLocaleString('es-BO') : val;
  };

  // Normalizar datos a objetos estructurados { date, label, value }
  const pointsData = Array.isArray(data)
    ? data.map((item, idx) => {
        if (typeof item === 'number') {
          return { date: `Punto ${idx + 1}`, label: `Punto ${idx + 1}`, value: item };
        }
        if (item && typeof item === 'object') {
          const val = Number(item.value ?? item.valor ?? item.sales ?? item.monto ?? item.total ?? 0);
          return {
            date: String(item.date ?? item.fecha ?? item.hora ?? `Punto ${idx + 1}`),
            label: String(item.label ?? item.date ?? item.fecha ?? `Punto ${idx + 1}`),
            value: isNaN(val) ? 0 : val,
          };
        }
        return { date: `Punto ${idx + 1}`, label: `Punto ${idx + 1}`, value: 0 };
      })
    : [];

  const svgWidth = 220;
  const svgHeight = height || 44;
  const padX = 6;
  const padY = 7;

  const hasData = pointsData.length > 0;
  const allZeroes = hasData && pointsData.every((p) => p.value === 0);

  // Si no hay datos o todos son 0: línea base horizontal limpia
  if (!hasData || allZeroes) {
    const yBase = svgHeight - padY;
    return (
      <div className={`w-full overflow-hidden pointer-events-none relative ${className}`} style={{ height: `${svgHeight}px` }}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          className="w-full h-full block opacity-40"
        >
          <line
            x1={padX}
            y1={yBase}
            x2={svgWidth - padX}
            y2={yBase}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
        </svg>
      </div>
    );
  }

  // Si hay exactamente 1 punto con valor: trazo continuo con marcador activo y tooltip
  if (pointsData.length === 1) {
    const p = pointsData[0];
    const yCenter = svgHeight / 2;
    const isHovered = hoverIndex === 0;

    return (
      <div
        ref={containerRef}
        onMouseMove={() => setHoverIndex(0)}
        onMouseLeave={() => setHoverIndex(null)}
        className={`w-full relative select-none cursor-crosshair group ${className}`}
        style={{ height: `${svgHeight}px` }}
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          className="w-full h-full block overflow-visible"
        >
          {/* Línea horizontal sólida indicativa */}
          <line
            x1={padX}
            y1={yCenter}
            x2={svgWidth - padX}
            y2={yCenter}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity="0.75"
          />

          {/* Marcador visible al final */}
          <g>
            <circle
              cx={svgWidth - padX - 4}
              cy={yCenter}
              r={isHovered ? 5.5 : 4}
              fill={strokeColor}
              opacity={isHovered ? 0.35 : 0.25}
            />
            <circle
              cx={svgWidth - padX - 4}
              cy={yCenter}
              r={isHovered ? 3.5 : 2.5}
              fill="#ffffff"
              stroke={strokeColor}
              strokeWidth={isHovered ? 2 : 1.8}
            />
          </g>
        </svg>

        {/* Tooltip flotante interactivo */}
        {isHovered && (
          <div
            className="absolute bottom-full mb-1.5 right-2 pointer-events-none z-30 transition-transform duration-75"
          >
            <div className="bg-neutral-900/95 text-white backdrop-blur-xs text-[10px] font-medium py-1 px-2 rounded-md shadow-xl border border-neutral-700/60 whitespace-nowrap flex items-center gap-1.5 leading-none">
              <span className="text-neutral-300 font-semibold">{p.label || p.date}:</span>
              <span className="font-bold font-sans text-white">{renderFormattedVal(p.value)}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const values = pointsData.map((p) => p.value);
  const maxVal = Math.max(...values);
  const minVal = Math.min(...values);
  const range = maxVal - minVal || 1;

  // Coordenadas para cada punto en el SVG
  const coords = pointsData.map((p, idx) => {
    const x = padX + (idx / (pointsData.length - 1)) * (svgWidth - padX * 2);
    const normalized = (p.value - minVal) / range;
    const y = svgHeight - padY - normalized * (svgHeight - padY * 2);
    return { x, y, ...p };
  });

  // Generador de curva suavizada mediante Bezier cúbica
  const generateSmoothPath = (pts) => {
    if (pts.length <= 1) return '';
    if (pts.length === 2) {
      return `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
    }

    const smoothing = 0.15;
    const line = (pointA, pointB) => {
      const lengthX = pointB.x - pointA.x;
      const lengthY = pointB.y - pointA.y;
      return {
        length: Math.sqrt(Math.pow(lengthX, 2) + Math.pow(lengthY, 2)),
        angle: Math.atan2(lengthY, lengthX),
      };
    };

    const controlPoint = (current, previous, next, reverse) => {
      const p = previous || current;
      const n = next || current;
      const o = line(p, n);
      const angle = o.angle + (reverse ? Math.PI : 0);
      const length = o.length * smoothing;
      const x = current.x + Math.cos(angle) * length;
      const y = current.y + Math.sin(angle) * length;
      return { x, y };
    };

    return pts.reduce((acc, point, i, a) => {
      if (i === 0) return `M ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
      const cp1 = controlPoint(a[i - 1], a[i - 2], point, false);
      const cp2 = controlPoint(point, a[i - 1], a[i + 1], true);
      return `${acc} C ${cp1.x.toFixed(1)},${cp1.y.toFixed(1)} ${cp2.x.toFixed(1)},${cp2.y.toFixed(1)} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    }, '');
  };

  const pathD = generateSmoothPath(coords);
  const lastPoint = coords[coords.length - 1];

  // Manejo de eventos de hover interactivo
  const handleMouseMove = (e) => {
    if (!containerRef.current || coords.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const relativeX = (clientX / rect.width) * svgWidth;

    // Encontrar el punto más cercano en el eje X
    let closestIdx = 0;
    let minDiff = Infinity;
    coords.forEach((pt, idx) => {
      const diff = Math.abs(pt.x - relativeX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoverIndex(closestIdx);
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  const activePoint = hoverIndex !== null ? coords[hoverIndex] : null;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`w-full relative select-none cursor-crosshair group ${className}`}
      style={{ height: `${svgHeight}px` }}
    >
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        preserveAspectRatio="none"
        className="w-full h-full block overflow-visible"
      >
        {/* Línea principal nítida */}
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Línea vertical de seguimiento en hover */}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padY}
            x2={activePoint.x}
            y2={svgHeight - padY}
            stroke={strokeColor}
            strokeWidth="1"
            strokeDasharray="2 2"
            opacity="0.6"
          />
        )}

        {/* Marcador visible al final de la línea indicando el valor actual */}
        {lastPoint && hoverIndex === null && (
          <g>
            <circle
              cx={lastPoint.x}
              cy={lastPoint.y}
              r="4.5"
              fill={strokeColor}
              opacity="0.25"
            />
            <circle
              cx={lastPoint.x}
              cy={lastPoint.y}
              r="2.5"
              fill="#ffffff"
              stroke={strokeColor}
              strokeWidth="1.8"
            />
          </g>
        )}

        {/* Marcador interactivo del punto activo en hover */}
        {activePoint && (
          <g>
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="5"
              fill={strokeColor}
              opacity="0.3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="3"
              fill="#ffffff"
              stroke={strokeColor}
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {/* Tooltip flotante interactivo */}
      {activePoint && (
        <div
          className="absolute bottom-full mb-1.5 -translate-x-1/2 pointer-events-none z-30 transition-transform duration-75"
          style={{
            left: `${(activePoint.x / svgWidth) * 100}%`,
          }}
        >
          <div className="bg-neutral-900/95 text-white backdrop-blur-xs text-[10px] font-medium py-1 px-2 rounded-md shadow-xl border border-neutral-700/60 whitespace-nowrap flex items-center gap-1.5 leading-none">
            <span className="text-neutral-300 font-semibold">{activePoint.label || activePoint.date}:</span>
            <span className="font-bold font-sans text-white">{renderFormattedVal(activePoint.value)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default MiniSparkline;
