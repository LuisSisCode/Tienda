import React, { useState } from 'react';
import { ArrowUpRight, ArrowDownRight, Info } from 'lucide-react';
import MiniSparkline from './MiniSparkline';

/**
 * KpiCard — Tarjeta métrica reutilizable para paneles ERP/POS.
 *
 * Cumple con:
 * - Fondo blanco, borde 1px gris claro uniforme, sin bordes laterales coloreados.
 * - Micro-interacción de elevación al hover (hover:-translate-y-0.5 hover:shadow-lg).
 * - Tipografía sans-serif de alto impacto para el valor principal.
 * - Badge y sparkline con color semántico basado en la tendencia real (verde = positivo, rojo = negativo).
 * - Marcador de valor final y tooltip interactivo con fecha y valor.
 * - Botón (i) accesible con tooltip explicativo de cálculo.
 * - Contexto temporal claro ("vs. ayer", "vs. mes anterior", etc.).
 *
 * @param {Object} props
 * @param {string} props.title - Nombre de la métrica (ej. "Ventas de Hoy")
 * @param {string|number} props.value - Valor principal formateado (ej. "Bs 4,379.00")
 * @param {string} [props.subtext] - Texto secundario dinámico (ej. "5 ventas realizadas hoy")
 * @param {string} [props.period] - Contexto temporal (ej. "vs. ayer", "vs. mes anterior")
 * @param {number|null} [props.trend] - Variación porcentual (+15.2, -4.5, null)
 * @param {'positive'|'negative'|'neutral'|'auto'} [props.trendType='auto'] - Forzar tipo de tendencia
 * @param {string} [props.infoTooltip] - Explicación de cómo se calcula la métrica
 * @param {React.ComponentType} [props.icon] - Ícono de Lucide
 * @param {string} [props.iconClassName] - Clases de estilo para el contenedor del ícono
 * @param {Array} [props.sparkData] - Datos reales para el sparkline
 * @param {function} [props.formatSparkValue] - Función formateadora para el tooltip del sparkline
 * @param {boolean} [props.loading=false] - Estado de carga con skeleton
 * @param {function} [props.onClick] - Manejador de click interactivo
 * @param {string} [props.className] - Clases adicionales
 */
export const KpiCard = ({
  title,
  value,
  subtext,
  period,
  trend = null,
  trendType = 'auto',
  sparkColor = null,
  color = null,
  infoTooltip,
  icon: Icon,
  iconClassName = 'bg-neutral-100 text-neutral-700',
  sparkData = [],
  formatSparkValue = null,
  loading = false,
  onClick,
  className = '',
}) => {
  const [showInfo, setShowInfo] = useState(false);

  // Determinar la tendencia semántica real
  let effectiveTrend = 'neutral';
  if (trendType === 'positive' || trendType === 'negative' || trendType === 'neutral') {
    effectiveTrend = trendType;
  } else if (trend !== null && !isNaN(trend)) {
    effectiveTrend = trend > 0 ? 'positive' : trend < 0 ? 'negative' : 'neutral';
  }

  const isPositive = effectiveTrend === 'positive';
  const isNegative = effectiveTrend === 'negative';

  const TrendIcon = isPositive ? ArrowUpRight : ArrowDownRight;

  const handleKeyDown = (e) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      role={onClick ? 'button' : 'region'}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      aria-label={`${title}: ${value}. ${subtext || ''}`}
      className={`bg-white border border-neutral-200/80 rounded-2xl p-5 flex flex-col justify-between min-h-[215px] select-none relative group transition-all duration-200 ${
        showInfo ? 'z-50 shadow-lg' : 'hover:z-20 z-0'
      } ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg hover:border-neutral-300' : 'cursor-default shadow-xs hover:shadow-md'
      } ${className}`}
    >
      {/* ── ZONA 1: Encabezado (Título + Contexto + Info + Ícono) ── */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="space-y-0.5 min-w-0 pr-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 truncate block">
              {title}
            </span>

            {/* Ícono de información (i) con tooltip explicativo */}
            {infoTooltip && (
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  aria-label={`Información sobre ${title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowInfo(!showInfo);
                  }}
                  onMouseEnter={() => setShowInfo(true)}
                  onMouseLeave={() => setShowInfo(false)}
                  onFocus={() => setShowInfo(true)}
                  onBlur={() => setShowInfo(false)}
                  className="text-neutral-400 hover:text-neutral-600 focus:outline-hidden rounded-full p-0.5 transition-colors "
                >
                  <Info size={13} strokeWidth={2.2} />
                </button>

                {/* Popover explicativo elevado con z-index alto */}
                {showInfo && (
                  <div className="absolute left-0 top-full mt-2 z-50 w-64 max-w-[280px] p-3 bg-neutral-900/95 backdrop-blur-xs text-white text-[11px] leading-relaxed rounded-xl shadow-2xl border border-neutral-700/90 pointer-events-none animate-fade-in whitespace-normal">
                    <p className="font-medium">{infoTooltip}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Contexto temporal claro */}
          {period && (
            <p className="text-[10px] font-semibold text-neutral-400 tracking-normal">
              {period}
            </p>
          )}
        </div>

        {/* Ícono de la métrica */}
        {Icon && (
          <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${iconClassName}`}>
            <Icon size={18} strokeWidth={2} />
          </div>
        )}
      </div>

      {/* ── ZONA 2: Número principal sans-serif + Badge de tendencia + Subtexto ── */}
      <div className="my-2.5 shrink-0">
        {loading ? (
          <div className="space-y-2">
            <div className="h-8 w-32 rounded-lg bg-neutral-100 animate-pulse" />
            <div className="h-3.5 w-40 rounded bg-neutral-100 animate-pulse" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              {/* Tipografía Sans-Serif moderna y nítida */}
              <h3 className="font-sans font-extrabold text-neutral-900 tracking-tight text-2xl sm:text-[26px] leading-tight">
                {value}
              </h3>

              {/* Badge semántico de porcentaje según la tendencia real */}
              {trend !== null && !isNaN(trend) && (
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                    isPositive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isNegative
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                  }`}
                  aria-label={`Variación: ${trend > 0 ? '+' : ''}${trend}%`}
                >
                  {trend !== 0 && <TrendIcon size={12} strokeWidth={2.5} />}
                  {trend > 0 ? '+' : ''}{Math.abs(trend).toFixed(1)}%
                </span>
              )}
            </div>

            {/* Subtexto descriptivo 100% dinámico */}
            {subtext && (
              <p className="text-[11px] font-medium mt-1 text-neutral-400 leading-tight truncate">
                {subtext}
              </p>
            )}
          </>
        )}
      </div>

      {/* ── ZONA 3: Sparkline interactivo con datos reales y marcador final ── */}
      <div className="pt-2 border-t border-neutral-100/80 mt-auto">
        {loading ? (
          <div className="h-9 w-full bg-neutral-50 rounded-lg animate-pulse" />
        ) : (
          <MiniSparkline
            data={sparkData}
            trend={effectiveTrend}
            color={sparkColor || color}
            height={38}
            strokeWidth={1.8}
            formatValue={formatSparkValue}
          />
        )}
      </div>
    </div>
  );
};

export default KpiCard;
