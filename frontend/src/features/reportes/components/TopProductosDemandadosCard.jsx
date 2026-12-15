import React, { useState, useMemo } from 'react';
import { Trophy, ShoppingBag } from 'lucide-react';

/**
 * Componente: TopProductosDemandadosCard
 * 
 * Visualización analítica premium tipo ERP/POS:
 * "TOP PRODUCTOS MÁS DEMANDADOS"
 * - Extrae dinámicamente los ingresos acumulados totales de cada producto (soporta ingresos, revenue, monto, amount, total, valor).
 * - Extrae dinámicamente las unidades transaccionadas de cada producto (soporta unidades, unidades_vendidas, units, cantidad, qty).
 * - Conectado a la Base de Datos con cálculo del producto Líder #1 y % del total general.
 */

// Eliminado FALLBACK_PRODUCTOS

const TopProductosDemandadosCard = ({
  data = [],
  title = "TOP PRODUCTOS MÁS DEMANDADOS",
  subtitle = "Ranking por ingresos acumulados en el período (Ventas + Alquileres)",
  moneda = "Bs",
  className = "",
}) => {
  const [topLimit, setTopLimit] = useState(5); // 5 | 10 | 20 | 'all'
  const [hoveredId, setHoveredId] = useState(null);

  // 1. Normalizar, calcular total y ordenar descendentemente por Ingresos DESC, luego Unidades DESC
  const { productosOrdenados, productoLider, totalIngresosGeneral } = useMemo(() => {
    const rawList = Array.isArray(data) ? data : [];

    // Helper para obtener ingresos sin importar cómo los devuelva el endpoint backend
    const parseIngresos = (p) => {
      if (p.total_ingresos !== undefined && p.total_ingresos !== null) return Number(p.total_ingresos);
      if (p.ingresos !== undefined && p.ingresos !== null) return Number(p.ingresos);
      if (p.revenue !== undefined && p.revenue !== null) return Number(p.revenue);
      if (p.monto !== undefined && p.monto !== null) return Number(p.monto);
      if (p.amount !== undefined && p.amount !== null) return Number(p.amount);
      if (p.total !== undefined && p.total !== null) return Number(p.total);
      if (p.valor !== undefined && p.valor !== null) return Number(p.valor);
      if (p.utilidad !== undefined && p.utilidad !== null) return Number(p.utilidad);
      return 0;
    };


    // Helper para obtener unidades transaccionadas
    const parseUnidades = (p) => {
      if (p.unidades !== undefined && p.unidades !== null) return Number(p.unidades);
      if (p.unidades_vendidas !== undefined && p.unidades_vendidas !== null) return Number(p.unidades_vendidas);
      if (p.units !== undefined && p.units !== null) return Number(p.units);
      if (p.cantidad !== undefined && p.cantidad !== null) return Number(p.cantidad);
      if (p.qty !== undefined && p.qty !== null) return Number(p.qty);
      if (p.count !== undefined && p.count !== null) return Number(p.count);
      return 1;
    };

    // Calcular el total general de todos los productos para sacar % del total
    const grandTotal = rawList.reduce((acc, p) => acc + parseIngresos(p), 0);

    // Mapear y ordenar exclusivamente los datos que provienen de la BD
    const sorted = [...rawList]
      .map((p, idx) => {
        const ingresos = parseIngresos(p);
        const unidades = parseUnidades(p);
        const pctTotal = grandTotal > 0 ? (ingresos / grandTotal) * 100 : Number(p.pctTotal ?? p.porcentaje ?? p.percent ?? p.progress ?? 0);

        return {
          id: p.id || p.id_producto || `prod-${idx}`,
          nombre: p.nombre || p.name || p.title || 'Producto',
          categoria: p.categoria?.nombre || (typeof p.categoria === 'string' ? p.categoria : (p.category?.nombre || (typeof p.category === 'string' ? p.category : 'General'))),
          ingresos,
          unidades,
          pctTotal,
        };
      })
      .sort((a, b) => {
        if (b.ingresos !== a.ingresos) {
          return b.ingresos - a.ingresos; // 1er criterio: Ingresos DESC
        }
        return b.unidades - a.unidades; // 2do criterio: Unidades DESC
      });

    const lider = sorted[0] || null;

    return {
      productosOrdenados: sorted,
      productoLider: lider,
      totalIngresosGeneral: grandTotal,
    };
  }, [data]);

  // Filtrar según el selector topLimit (Top 5, Top 10, Top 20 o All)
  const productosVisibles = useMemo(() => {
    if (topLimit === 'all') return productosOrdenados;
    return productosOrdenados.slice(0, topLimit);
  }, [productosOrdenados, topLimit]);

  return (
    <div className={`w-full bg-white rounded-[20px] border border-neutral-200/80 shadow-xs p-6 sm:p-8 font-sans ${className}`}>
      
      {/* ── 1. ENCABEZADO Y SELECTOR TOP LIMIT ─────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-neutral-100">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100/80 shrink-0 shadow-2xs">
            <Trophy size={20} strokeWidth={2.2} />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-black text-neutral-900 uppercase tracking-wider flex items-center gap-2 leading-tight">
              🏆 {title}
            </h2>
            <p className="text-xs text-neutral-500 font-medium mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Selector Top Limit (Top 5 | Top 10 | Top 20) */}
        {productosOrdenados.length > 0 && (
          <div className="inline-flex items-center p-1 bg-neutral-100/90 rounded-xl border border-neutral-200/70 self-start sm:self-auto shrink-0 shadow-2xs">
            <button
              type="button"
              onClick={() => setTopLimit(5)}
              className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap ${
                topLimit === 5
                  ? 'bg-white text-neutral-900 shadow-2xs font-extrabold'
                  : 'text-neutral-500 hover:text-neutral-900 font-bold'
              }`}
            >
              Top 5
            </button>
            {productosOrdenados.length > 5 && (
              <button
                type="button"
                onClick={() => setTopLimit(10)}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap ${
                  topLimit === 10
                    ? 'bg-white text-neutral-900 shadow-2xs font-extrabold'
                    : 'text-neutral-500 hover:text-neutral-900 font-bold'
                }`}
              >
                Top 10
              </button>
            )}
            {productosOrdenados.length > 10 && (
              <button
                type="button"
                onClick={() => setTopLimit('all')}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap ${
                  topLimit === 'all'
                    ? 'bg-white text-neutral-900 shadow-2xs font-extrabold'
                    : 'text-neutral-500 hover:text-neutral-900 font-bold'
                }`}
              >
                Ver todos ({productosOrdenados.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── 2. ESTADO VACÍO O LISTADO DE RANKING REAL DE LA BASE DE DATOS ───────── */}
      {productosVisibles.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-neutral-50 border border-neutral-100 flex items-center justify-center text-neutral-400 mb-1">
            <ShoppingBag size={24} className="opacity-40 stroke-[1.5]" />
          </div>
          <h4 className="text-xs font-bold text-neutral-700 uppercase tracking-wide">Sin registros de ventas en este período</h4>
          <p className="text-xs text-neutral-400 max-w-sm font-medium">
            No existen transacciones de productos registradas en la base de datos para el rango de fechas seleccionado.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5 pt-6">
          {productosVisibles.map((prod, idx) => {
            const rank = idx + 1;
            const isHovered = hoveredId === prod.id;

            // Porcentaje de barra respecto al Producto Líder #1
            const maxIngresoLider = productoLider ? productoLider.ingresos : 1;
            const pctBarraLider = maxIngresoLider > 0 ? (prod.ingresos / maxIngresoLider) * 100 : 0;

            // Estilo badge del puesto numerado
            let rankBadgeStyle = "bg-neutral-100 text-neutral-600 border-neutral-200";
            if (rank === 1) rankBadgeStyle = "bg-amber-100 text-amber-800 border-amber-300 font-black shadow-2xs";
            if (rank === 2) rankBadgeStyle = "bg-slate-100 text-slate-700 border-slate-300 font-black shadow-2xs";
            if (rank === 3) rankBadgeStyle = "bg-amber-50 text-amber-900 border-amber-200/80 font-black shadow-2xs";

            return (
              <div
                key={prod.id}
                onMouseEnter={() => setHoveredId(prod.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`p-4 rounded-2xl border transition-all duration-200 space-y-2.5 ${
                  isHovered
                    ? 'bg-neutral-50 border-neutral-300 shadow-xs translate-x-1'
                    : 'bg-white border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50/50'
                }`}
              >
                {/* FILA SUPERIOR DE INFORMACIÓN: NOMBRE, CATEGORÍA, INGRESO, UNIDADES */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  
                  {/* IZQUIERDA: Círculo de Puesto + Nombre + Categoría */}
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    {/* Círculo Numerado del Ranking */}
                    <span className={`w-7 h-7 rounded-full shrink-0 border flex items-center justify-center text-xs transition-transform duration-200 ${rankBadgeStyle} ${isHovered ? 'scale-110' : ''}`}>
                      {rank}
                    </span>

                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-bold text-neutral-900 truncate leading-tight" title={prod.nombre}>
                        {prod.nombre}
                      </h3>
                      <p className="text-[11px] text-neutral-400 font-medium truncate mt-0.5 flex items-center space-x-2">
                        <span className="text-neutral-500 font-semibold">{prod.categoria}</span>
                        <span>•</span>
                        <span className="text-neutral-400">{prod.unidades} {prod.unidades === 1 ? 'unidad transaccionada' : 'unidades transaccionadas'}</span>
                      </p>
                    </div>
                  </div>

                  {/* DERECHA: Monto de Ingresos Destacado + % del Ingreso Total */}
                  <div className="text-left sm:text-right shrink-0 whitespace-nowrap ml-10 sm:ml-0">
                    <span className="text-sm sm:text-base font-black text-neutral-900 font-mono tracking-tight block leading-tight">
                      {moneda} {prod.ingresos.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-neutral-400 font-semibold block mt-0.5">
                      {prod.pctTotal.toLocaleString('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% del ingreso total
                    </span>
                  </div>
                </div>

                {/* BARRA DE RENDIMIENTO HORIZONTAL PROPORCIONAL AL LÍDER #1 */}
                <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-700 ease-out"
                    style={{
                      width: `${Math.max(pctBarraLider, 2)}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── 3. RESUMEN INFERIOR DEL PRODUCTO LÍDER (SI EXISTEN REGISTROS REALES) ── */}
      {productoLider && (
        <div className="mt-6 pt-4 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold text-neutral-600 gap-2">
          <div className="flex items-center space-x-2">
            <span className="text-amber-600 font-black">Líder del Período:</span>
            <span className="text-neutral-900 font-extrabold">{productoLider.nombre}</span>
            <span className="text-neutral-400">({productoLider.categoria})</span>
          </div>

          <div className="flex items-center space-x-2 text-neutral-500">
            <span>Aportó el <strong className="text-blue-600 font-mono font-black">{productoLider.pctTotal.toLocaleString('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</strong> de los ingresos</span>
          </div>
        </div>
      )}

    </div>
  );
};

export default TopProductosDemandadosCard;
