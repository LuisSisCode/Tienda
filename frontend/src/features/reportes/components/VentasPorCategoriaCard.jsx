import React, { useState, useMemo } from 'react';
import { Award, ChevronDown, ChevronUp, Layers } from 'lucide-react';

/**
 * Componente: VentasPorCategoriaCard
 * 
 * Visualización dinámica y profesional de "Ventas por Categoría" tipo ERP/POS:
 * - Gráfico Doughnut dinámico ampliado (210px) adaptado a cualquier número de categorías.
 * - Centro del donut enfocado en la categoría "LÍDER TOP" sin truncar texto.
 * - Clasificación Top N + Agrupamiento inteligente en "Otras categorías" para listados largos.
 * - Botón "Ver todas" para explorar la lista completa.
 * - Layout totalmente responsive a nivel de texto y tarjetas.
 */

const PALETA_COLORES = [
  '#EC4899', // Rosa principal (Líder)
  '#6366F1', // Índigo / Violeta
  '#10B981', // Esmeralda / Verde
  '#F59E0B', // Ámbar / Naranja
  '#8B5CF6', // Púrpura
  '#06B6D4', // Cían
  '#F43F5E', // Rojo Carmesí
  '#14B8A6', // Teal
  '#3B82F6', // Azul
  '#94A3B8', // Gris Pizarra (Para "Otras")
];

const VentasPorCategoriaCard = ({
  items = [],
  title = "Ventas por Categoría",
  maxTopItems = 5,
  moneda = "Bs",
}) => {
  const [verTodas, setVerTodas] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // 1. Normalizar y ordenar categorías de mayor a menor monto/porcentaje
  const { totalMonto, sortedCategories, displayCategories, hasGrouped, liderTop } = useMemo(() => {
    if (!items || items.length === 0) {
      return { totalMonto: 0, sortedCategories: [], displayCategories: [], hasGrouped: false, liderTop: null };
    }

    const total = items.reduce((acc, cat) => acc + (cat.amount || cat.monto || 0), 0);

    // Mapeo ordenado descendentemente
    const sorted = [...items]
      .map((cat, idx) => {
        const amount = cat.amount || cat.monto || 0;
        const percent = total > 0 ? (amount / total) * 100 : (cat.percent ?? 0);
        return {
          id: cat.id || `cat-${idx}`,
          name: cat.nombre || cat.name || `Categoría ${idx + 1}`,
          amount,
          percent,
          color: cat.color || PALETA_COLORES[idx % PALETA_COLORES.length],
        };
      })
      .sort((a, b) => b.amount - a.amount);

    // Asignar color distintivo a cada posición ordenada
    sorted.forEach((cat, i) => {
      if (!items[i]?.color) {
        cat.color = PALETA_COLORES[i % (PALETA_COLORES.length - 1)];
      }
    });

    const topLider = sorted[0] || null;
    const isLargeList = sorted.length > maxTopItems + 1;

    let displayList = [];
    if (isLargeList && !verTodas) {
      const topPart = sorted.slice(0, maxTopItems);
      const remainingPart = sorted.slice(maxTopItems);

      const remainingAmount = remainingPart.reduce((acc, c) => acc + c.amount, 0);
      const remainingPercent = remainingPart.reduce((acc, c) => acc + c.percent, 0);

      displayList = [
        ...topPart,
        {
          id: 'otras-categorias',
          name: `Otras categorías (${remainingPart.length})`,
          amount: remainingAmount,
          percent: remainingPercent,
          color: '#94A3B8', // Gris neutro para agrupadas
          isGrouped: true,
          count: remainingPart.length,
        },
      ];
    } else {
      displayList = sorted;
    }

    return {
      totalMonto: total,
      sortedCategories: sorted,
      displayCategories: displayList,
      hasGrouped: isLargeList,
      liderTop: topLider,
    };
  }, [items, verTodas, maxTopItems]);

  // Cálculos SVG Donut Ampliado
  const size = 210;
  const strokeWidth = 24;
  const radius = 75;
  const circumference = 2 * Math.PI * radius; // ~471.24

  let accumulatedPercent = 0;

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white border border-neutral-200/80 shadow-2xs space-y-4 flex flex-col justify-between h-full font-sans">
      
      {/* ── ENCABEZADO DE LA TARJETA ────────────────────────────────────────── */}
      <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
        <h4 className="text-xs sm:text-sm font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-2 truncate">
          <Award size={18} className="text-pink-500 shrink-0" />
          <span className="truncate">{title}</span>
        </h4>

        <div className="flex items-center space-x-1.5">
          <span className="text-[10px] sm:text-xs font-bold text-pink-700 bg-pink-50 px-2.5 py-0.5 rounded-full border border-pink-100 whitespace-nowrap">
            {sortedCategories.length} {sortedCategories.length === 1 ? 'categoría' : 'categorías'}
          </span>
        </div>
      </div>

      {/* ── CONTENIDO PRINCIPAL: DONUT A LA IZQ / LISTA A LA DER ──────────── */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-6 py-2">
        
        {/* DONUT SVG DERECHO E INTERACTIVO (AMPLIADO A 210px) */}
        <div className="relative flex flex-col items-center justify-center shrink-0 w-52 h-52 sm:w-56 sm:h-56">
          <svg width="100%" height="100%" viewBox="0 0 210 210" className="transform -rotate-90 filter drop-shadow-xs">
            {/* Círculo fondo gris */}
            <circle cx="105" cy="105" r={radius} fill="transparent" stroke="#f1f5f9" strokeWidth={strokeWidth} />

            {/* Render de segmentos por categoría */}
            {displayCategories.map((cat, idx) => {
              const strokeDasharray = `${(cat.percent / 100) * circumference} ${circumference}`;
              const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
              accumulatedPercent += cat.percent;
              const isHovered = hoveredIndex === idx;

              return (
                <circle
                  key={cat.id}
                  cx="105"
                  cy="105"
                  r={radius}
                  fill="transparent"
                  stroke={cat.color}
                  strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300 cursor-pointer hover:opacity-90"
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                />
              );
            })}
          </svg>

          {/* CENTRO DEL DONUT: LÍDER TOP (AMPLIO Y 100% RESPONSIVE AL TEXTO) */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-3">
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-pink-600 bg-pink-50/90 px-2 py-0.5 rounded-md border border-pink-100 block shadow-2xs">
              LÍDER TOP
            </span>
            {liderTop ? (
              <>
                <span
                  className="text-xs sm:text-sm font-black text-neutral-900 block mt-1.5 leading-tight max-w-[125px] sm:max-w-[135px] text-center"
                  title={liderTop.name}
                >
                  {liderTop.name}
                </span>
                <span className="text-xs sm:text-sm font-black text-pink-600 font-mono block mt-0.5">
                  {liderTop.percent.toFixed(1).replace('.', ',')}%
                </span>
              </>
            ) : (
              <span className="text-xs font-bold text-neutral-400 block mt-1">Sin ventas</span>
            )}
          </div>
        </div>

        {/* LISTA DETALLADA DE CATEGORÍAS ADAPTABLE AL ANCHO DE PANTALLA */}
        <div className="w-full space-y-2 text-xs flex-1">
          <div className={`space-y-2 pr-1 ${verTodas ? 'max-h-64 overflow-y-auto scrollbar-thin' : ''}`}>
            {displayCategories.map((cat, idx) => {
              const isHovered = hoveredIndex === idx;

              return (
                <div
                  key={cat.id}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between p-2.5 sm:p-3 rounded-xl border transition-all duration-200 gap-2 ${
                    isHovered
                      ? 'bg-neutral-100/90 border-neutral-300 shadow-xs translate-x-0.5'
                      : 'bg-neutral-50/70 border-neutral-100 hover:bg-neutral-100/60'
                  }`}
                >
                  {/* Nombre + Indicador de color */}
                  <div className="flex items-center space-x-2.5 min-w-0 pr-2 flex-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs transition-transform duration-200"
                      style={{
                        backgroundColor: cat.color,
                        transform: isHovered ? 'scale(1.25)' : 'scale(1)',
                      }}
                    />
                    <span
                      className={`text-xs sm:text-sm font-bold truncate ${cat.isGrouped ? 'text-neutral-500 italic' : 'text-neutral-800'}`}
                      title={cat.name}
                    >
                      {cat.name}
                    </span>
                  </div>

                  {/* Porcentaje y Monto */}
                  <div className="flex items-center space-x-3 shrink-0 text-right ml-auto">
                    <span className="text-xs sm:text-sm font-extrabold text-pink-600 font-mono w-14 text-right">
                      {cat.percent.toFixed(1).replace('.', ',')}%
                    </span>
                    <span className="text-xs sm:text-sm font-black text-neutral-900 font-mono tracking-tight whitespace-nowrap min-w-[85px] text-right">
                      {moneda} {cat.amount.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* BOTÓN "VER TODAS / MOSTRAR TOP 5" */}
          {hasGrouped && (
            <button
              onClick={() => setVerTodas(!verTodas)}
              type="button"
              className="w-full mt-3 py-2 px-3 bg-neutral-100/90 hover:bg-neutral-200/70 text-neutral-700 font-bold text-xs rounded-xl border border-neutral-200/80 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-2xs"
            >
              <Layers size={14} className="text-pink-500" />
              <span>{verTodas ? 'Ver sólo Principales (Top 5)' : `Ver todas las categorías (${sortedCategories.length})`}</span>
              {verTodas ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>

      </div>

    </div>
  );
};

export default VentasPorCategoriaCard;
