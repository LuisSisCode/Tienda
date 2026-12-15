import React, { useState, useMemo } from 'react';
import { 
  Shirt, 
  Search, 
  Tag, 
  Layers, 
  Sparkles,
  Package,
  Boxes,
  DollarSign, 
  AlertTriangle,
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Award,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Heart,
  ShoppingBag,
  Footprints,
  Grid,
} from 'lucide-react';
import { TableSkeleton, KpiSkeleton, ChartSkeleton } from './SkeletonLoader';
import Pagination from '../../../shared/ui/Pagination';
import EmptyState from '../../../shared/ui/EmptyState';
import Button from '../../../shared/ui/Button';
import useDebounce from '../../../shared/hooks/useDebounce';
import { useReporteProductosV2 } from '../_hooks/useReportes';
import TopProductosDemandadosCard from './TopProductosDemandadosCard';
import KpiCard from '../../../shared/ui/KpiCard';

// ── MAPEADOR DE TEMAS VISUALES ÚNICOS POR CATEGORÍA (SIN COLORES REPETIDOS) ───────────
const getCategoryTheme = (name = '') => {
  const n = name.toLowerCase();

  // 1. FAJAS / MODELADORAS → Amatista & Púrpura Eléctrico
  if (n.includes('faja') || n.includes('modelador')) {
    return {
      bgHeader: 'from-[#0f041d] via-[#220743] to-[#3b0d6b]',
      iconBg: 'bg-gradient-to-br from-purple-500 to-violet-700 shadow-purple-500/30 border-purple-400/40',
      accentColor: 'text-purple-300',
      glowColor: 'bg-purple-500/20',
      borderColor: 'border-purple-400/30',
      statBg: 'bg-[#18052e]/80 border-purple-400/30',
      nodeColor: '#c084fc',
      poly1: '#d8b4fe',
      poly2: '#7e22ce',
      poly3: '#a855f7',
      poly4: '#3b0764',
      icon: Sparkles
    };
  }

  // 2. VESTIDOS / GALA → Rubí & Magenta Cristalino
  if (n.includes('vestido') || n.includes('gala') || n.includes('fiesta')) {
    return {
      bgHeader: 'from-[#1c0312] via-[#3d0624] to-[#630b3a]',
      iconBg: 'bg-gradient-to-br from-pink-500 to-rose-700 shadow-pink-500/30 border-pink-400/40',
      accentColor: 'text-pink-300',
      glowColor: 'bg-pink-500/20',
      borderColor: 'border-pink-400/30',
      statBg: 'bg-[#29051b]/80 border-pink-400/30',
      nodeColor: '#f472b6',
      poly1: '#fbcfe8',
      poly2: '#be185d',
      poly3: '#f43f5e',
      poly4: '#4c0519',
      icon: Shirt
    };
  }

  // 3. ROPA COLOMBIANA / JEANS → Ámbar Dorado & Topacio
  if (n.includes('colombian') || n.includes('jean') || n.includes('pantalon')) {
    return {
      bgHeader: 'from-[#170c01] via-[#351a02] to-[#592c04]',
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/30 border-amber-400/40',
      accentColor: 'text-amber-300',
      glowColor: 'bg-amber-500/20',
      borderColor: 'border-amber-400/30',
      statBg: 'bg-[#261302]/80 border-amber-400/30',
      nodeColor: '#fde047',
      poly1: '#fef08a',
      poly2: '#b45309',
      poly3: '#fbbf24',
      poly4: '#451a03',
      icon: Tag
    };
  }

  // 4. LENCERÍA & BRASIER → Carmesí Rubí Profundo
  if (n.includes('lencer') || n.includes('brasier') || n.includes('intima')) {
    return {
      bgHeader: 'from-[#1a0209] via-[#380516] to-[#5e0926]',
      iconBg: 'bg-gradient-to-br from-rose-500 to-red-700 shadow-rose-500/30 border-rose-400/40',
      accentColor: 'text-rose-300',
      glowColor: 'bg-rose-500/20',
      borderColor: 'border-rose-400/30',
      statBg: 'bg-[#28030f]/80 border-rose-400/30',
      nodeColor: '#fda4af',
      poly1: '#fecdd3',
      poly2: '#be123c',
      poly3: '#fb7185',
      poly4: '#4c0519',
      icon: Heart
    };
  }

  // 5. CALZADO & ZAPATOS → Turquesa Esmeralda & Jade
  if (n.includes('calzado') || n.includes('zapato') || n.includes('sandalia')) {
    return {
      bgHeader: 'from-[#011411] via-[#042c26] to-[#084b41]',
      iconBg: 'bg-gradient-to-br from-teal-500 to-emerald-700 shadow-teal-500/30 border-teal-400/40',
      accentColor: 'text-teal-300',
      glowColor: 'bg-teal-500/20',
      borderColor: 'border-teal-400/30',
      statBg: 'bg-[#03211c]/80 border-teal-400/30',
      nodeColor: '#5eead4',
      poly1: '#99f6e4',
      poly2: '#0f766e',
      poly3: '#2dd4bf',
      poly4: '#134e4a',
      icon: Footprints
    };
  }

  // 6. CARTERAS & BOLSOS → Fucsia Eléctrico & Púrpura Real
  if (n.includes('cartera') || n.includes('bolso') || n.includes('mochila')) {
    return {
      bgHeader: 'from-[#15031f] via-[#2f0744] to-[#4e0c6f]',
      iconBg: 'bg-gradient-to-br from-fuchsia-500 to-purple-700 shadow-fuchsia-500/30 border-fuchsia-400/40',
      accentColor: 'text-fuchsia-300',
      glowColor: 'bg-fuchsia-500/20',
      borderColor: 'border-fuchsia-400/30',
      statBg: 'bg-[#220432]/80 border-fuchsia-400/30',
      nodeColor: '#f0abfc',
      poly1: '#fae8ff',
      poly2: '#a21caf',
      poly3: '#e879f9',
      poly4: '#4a044e',
      icon: ShoppingBag
    };
  }

  // 7. ROPA BRASILERA / CASUAL → Cian Neón & Azul Océano
  if (n.includes('brasilera') || n.includes('casual') || n.includes('playa')) {
    return {
      bgHeader: 'from-[#021321] via-[#052846] to-[#084170]',
      iconBg: 'bg-gradient-to-br from-cyan-500 to-blue-700 shadow-cyan-500/30 border-cyan-400/40',
      accentColor: 'text-cyan-300',
      glowColor: 'bg-cyan-500/20',
      borderColor: 'border-cyan-400/30',
      statBg: 'bg-[#031d33]/80 border-cyan-400/30',
      nodeColor: '#67e8f9',
      poly1: '#a5f3fc',
      poly2: '#0369a1',
      poly3: '#38bdf8',
      poly4: '#082f49',
      icon: Shirt
    };
  }

  // 8. ACCESORIOS / BLUSAS / OTROS → Índigo Eléctrico & Noche
  if (n.includes('accesorio') || n.includes('blusa') || n.includes('top')) {
    return {
      bgHeader: 'from-[#06081e] via-[#0d1440] to-[#162166]',
      iconBg: 'bg-gradient-to-br from-indigo-500 to-blue-700 shadow-indigo-500/30 border-indigo-400/40',
      accentColor: 'text-indigo-300',
      glowColor: 'bg-indigo-500/20',
      borderColor: 'border-indigo-400/30',
      statBg: 'bg-[#0a0f30]/80 border-indigo-400/30',
      nodeColor: '#a5b4fc',
      poly1: '#c7d2fe',
      poly2: '#4338ca',
      poly3: '#818cf8',
      poly4: '#1e1b4b',
      icon: Tag
    };
  }

  // 0. CATÁLOGO GENERAL (TODAS) → Zafiro Cósmico & Azul Cobalto
  return {
    bgHeader: 'from-[#020b1f] via-[#07204b] to-[#0a3575]',
    iconBg: 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-blue-500/30 border-blue-400/40',
    accentColor: 'text-cyan-300',
    glowColor: 'bg-blue-500/20',
    borderColor: 'border-blue-400/30',
    statBg: 'bg-[#071936]/80 border-blue-400/30',
    nodeColor: '#38bdf8',
    poly1: '#00d2ff',
    poly2: '#0047ba',
    poly3: '#38bdf8',
    poly4: '#1e3a8a',
    icon: Boxes
  };
};

// ── COMPONENTE DE THUMBNAIL CON FALLBACK ─────────────────────────────────────
const ProductThumbnail = ({ src, alt = 'Producto', className = 'w-10 h-10' }) => {
  const [imgError, setImgError] = useState(false);

  if (!src || imgError) {
    return (
      <div className={`${className} rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-400 shrink-0 select-none shadow-2xs`}>
        <Shirt size={18} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={`${className} rounded-lg object-cover border border-neutral-200 shrink-0 shadow-2xs`}
      onError={() => setImgError(true)}
    />
  );
};

// ── FORMATEADOR MONEDA BS Y PORCENTAJES ──────────────────────────────────────
const formatBs = (val) => {
  if (val === null || val === undefined) return 'Bs 0,00';
  return `Bs ${Number(val).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatPct = (val, decimals = 2) => {
  if (val === null || val === undefined || isNaN(val)) return `0,${'0'.repeat(decimals)}%`;
  return `${Number(val).toLocaleString('es-BO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`;
};

// ── COMPONENTE PRINCIPAL PRODUCTOSTAB ─────────────────────────────────────────
const ProductosTab = ({ apiParams = {}, selectedInventarioId: parentInventarioId = null, onSelectInventarioId }) => {
  // Estado local o controlado desde el padre para categoría de inventario
  const [localInventarioId, setLocalInventarioId] = useState(null);
  const selectedInventarioId = parentInventarioId !== null ? parentInventarioId : localInventarioId;

  const setSelectedInventarioId = (val) => {
    setLocalInventarioId(val);
    if (onSelectInventarioId) onSelectInventarioId(val);
  };
  const [searchTerm, setSearchTerm]                     = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);

  const [tipoManejoFilter, setTipoManejoFilter]   = useState('todos');
  const [estadoStockFilter, setEstadoStockFilter] = useState('todos');
  const [sortBy, setSortBy]                       = useState('nombre');
  const [sortDir, setSortDir]                     = useState('asc');
  const [currentPage, setCurrentPage]             = useState(1);
  const [pageSize, setPageSize]                   = useState(15);
  const [expandedRows, setExpandedRows]           = useState({});
  const [topMetric, setTopMetric]                 = useState('ingresos'); // 'ingresos' | 'utilidad' | 'unidades' | 'margen'
  const [colorPage, setColorPage]                 = useState(1);

  // Query Params combinados
  const queryParams = useMemo(() => {
    return {
      ...apiParams,
      ...(selectedInventarioId && { id_inventario: selectedInventarioId }),
      ...(debouncedSearch && { buscar: debouncedSearch }),
      ...(tipoManejoFilter !== 'todos' && { tipo_manejo: tipoManejoFilter }),
      ...(estadoStockFilter !== 'todos' && { estado_stock: estadoStockFilter }),
      ...(sortBy && { sort_by: sortBy, sort_dir: sortDir }),
      page: currentPage,
      per_page: pageSize,
    };
  }, [apiParams, selectedInventarioId, debouncedSearch, tipoManejoFilter, estadoStockFilter, sortBy, sortDir, currentPage, pageSize]);

  // Hook v2
  const { data, isLoading, isFetching, isError, refetch } = useReporteProductosV2(queryParams);

  // Reset a pág 1 cuando cambien filtros o búsqueda
  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleTipoManejoChange = (e) => {
    setTipoManejoFilter(e.target.value);
    setCurrentPage(1);
  };

  const handleEstadoStockChange = (e) => {
    setEstadoStockFilter(e.target.value);
    setCurrentPage(1);
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  const toggleRowExpanded = (prodId) => {
    setExpandedRows(prev => ({ ...prev, [prodId]: !prev[prodId] }));
  };

  // Render sort icon
  const renderSortIcon = (field) => {
    if (sortBy !== field) return <ArrowUpDown size={12} className="text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />;
    return sortDir === 'asc' 
      ? <ArrowUp size={12} className="text-indigo-600" />
      : <ArrowDown size={12} className="text-indigo-600" />;
  };

  // Paginación local de la tarjeta de Distribución por Color (6 colores por página, ordenados por cantidad)
  const COLORS_PER_PAGE = 6;
  const rawColoresList = useMemo(() => {
    const list = data?.donuts?.distribucion_talla_color?.colores ?? [];
    return [...list].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  }, [data?.donuts?.distribucion_talla_color?.colores]);

  const totalColorPages = Math.max(1, Math.ceil(rawColoresList.length / COLORS_PER_PAGE));
  const safeColorPage = Math.min(colorPage, totalColorPages);

  const paginatedColores = useMemo(() => {
    const start = (safeColorPage - 1) * COLORS_PER_PAGE;
    return rawColoresList.slice(start, start + COLORS_PER_PAGE);
  }, [rawColoresList, safeColorPage]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <KpiSkeleton count={6} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ChartSkeleton height={280} />
          <ChartSkeleton height={280} />
          <ChartSkeleton height={280} />
        </div>
        <TableSkeleton rows={8} cols={7} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-neutral-200 text-center space-y-4 shadow-2xs">
        <AlertTriangle size={40} className="mx-auto text-amber-500 animate-bounce" />
        <h3 className="text-lg font-extrabold text-neutral-800">Error al cargar el reporte de productos</h3>
        <p className="text-xs text-neutral-500 max-w-md mx-auto">
          No se pudo conectar con el servidor para obtener los datos del catálogo. Por favor reintenta.
        </p>
        <Button variant="outline" onClick={() => refetch()} icon={RefreshCw}>
          Reintentar conexión
        </Button>
      </div>
    );
  }

  const { kpis: rawKpis = {}, donuts = {}, top_productos = {}, alertas_stock = {}, tabla = {} } = data || {};

  const kpis = {
    productos_activos: rawKpis.productos_activos ?? { valor: 0, variacion_pct: null },
    stock_bajo: rawKpis.stock_bajo ?? { valor: 0, variacion_pct: null },
    productos_agotados: rawKpis.productos_agotados ?? rawKpis.stock_agotado ?? { valor: 0, variacion_pct: null },
    stock_agotado: rawKpis.stock_agotado ?? rawKpis.productos_agotados ?? { valor: 0, variacion_pct: null },
    ingresos_totales: rawKpis.ingresos_totales ?? { valor: 0, variacion_pct: null, variacion_anual_pct: null },
    utilidad_total: rawKpis.utilidad_total ?? rawKpis.utilidad_neta ?? { valor: 0, variacion_pct: null },
    utilidad_neta: rawKpis.utilidad_neta ?? rawKpis.utilidad_total ?? { valor: 0, variacion_pct: null },
    margen_ponderado: rawKpis.margen_ponderado ?? rawKpis.margen_promedio ?? { valor: 0, variacion_pct: null },
    margen_promedio: rawKpis.margen_promedio ?? rawKpis.margen_ponderado ?? { valor: 0, variacion_pct: null },
    salud_costeo: rawKpis.salud_costeo ?? rawKpis.costeo_auditoria ?? { pct_con_costo_cargado: 100, unidades_sin_costo: 0, unidades_totales: 0 },
    costeo_auditoria: rawKpis.costeo_auditoria ?? rawKpis.salud_costeo ?? { pct_con_costo_cargado: 100, unidades_sin_costo: 0, unidades_totales: 0 },
  };

  const totalCatalogProducts = kpis.productos_activos.valor;

  // Selección de lista para Top Productos
  const topListMap = {
    ingresos: top_productos?.por_ingresos ?? [],
    utilidad: top_productos?.por_utilidad ?? [],
    unidades: top_productos?.por_unidades ?? [],
    margen:   top_productos?.por_margen ?? [],
  };
  const currentTopList = topListMap[topMetric] || [];
  const maxTopValue = currentTopList.length > 0 
    ? Math.max(...currentTopList.map(item => {
        if (topMetric === 'ingresos') return item.ingresos;
        if (topMetric === 'utilidad') return item.utilidad;
        if (topMetric === 'unidades') return item.unidades_vendidas;
        return item.margen_pct;
      })) || 1
    : 1;

  // Resolución de categoría activa y tema visual (Degradados temáticos)
  const categoriesList = data.categorias_lista ?? data.categorias ?? data.categorias_inventario ?? (data.donuts?.por_categoria ?? []).map(c => ({ id_inventario: c.id_inventario ?? c.id, nombre: c.nombre ?? c.name }));
  const activeCategoryObj = selectedInventarioId 
    ? categoriesList.find(c => String(c.id_inventario) === String(selectedInventarioId))
    : null;
  const activeCategoryName = activeCategoryObj ? activeCategoryObj.nombre : 'Catálogo General de Inventario';
  const currentTheme = getCategoryTheme(activeCategoryObj ? activeCategoryObj.nombre : '');
  const HeaderIcon = currentTheme.icon;

  // Sparklines dinámicos reales derivados de la respuesta de la API
  const topIngresosList  = top_productos?.por_ingresos ?? [];
  const topUtilidadList  = top_productos?.por_utilidad ?? [];
  const topMargenList    = top_productos?.por_margen ?? [];
  const stockCriticoList = alertas_stock?.criticos ?? [];
  const categoriasDonut  = donuts?.por_categoria ?? [];

  const sparkUtilidad = topUtilidadList.length > 0 
    ? topUtilidadList.map(p => ({ date: p.nombre || p.name, label: p.nombre || p.name, value: Number(p.utilidad ?? 0) }))
    : [{ date: 'Catálogo', label: 'Catálogo', value: kpis.utilidad_total.valor }];

  const sparkVentas = topIngresosList.length > 0 
    ? topIngresosList.map(p => ({ date: p.nombre || p.name, label: p.nombre || p.name, value: Number(p.ingresos ?? 0) }))
    : [{ date: 'Catálogo', label: 'Catálogo', value: kpis.ingresos_totales.valor }];

  const sparkMargen = topMargenList.length > 0 
    ? topMargenList.map(p => ({ date: p.nombre || p.name, label: p.nombre || p.name, value: Number(p.margen_pct ?? 0) }))
    : [{ date: 'Catálogo', label: 'Catálogo', value: kpis.margen_ponderado.valor }];

  const sparkModelos = categoriasDonut.length > 0 
    ? categoriasDonut.map(c => ({ date: c.nombre || c.name, label: c.nombre || c.name, value: Number(c.unidades ?? c.count ?? 0) }))
    : [{ date: 'Catálogo', label: 'Catálogo', value: kpis.productos_activos.valor }];

  const sparkStockCritico = stockCriticoList.length > 0 
    ? stockCriticoList.map(p => ({ date: p.nombre || p.name, label: p.nombre || p.name, value: Number(p.stock_actual ?? 0) }))
    : [{ date: 'Catálogo', label: 'Catálogo', value: kpis.stock_bajo.valor }];

  return (
    <div className="space-y-6 animate-fade-in font-sans">

      {/* ── 1. HEADER ENRIQUECIDO (DISEÑO CRYSTALLINE SAPPHIRE & CONSTELLATION MESH CON MOVIMIENTO Y COLORES DINÁMICOS) ───────────── */}
      <div className={`bg-gradient-to-r ${currentTheme.bgHeader} rounded-3xl p-6 text-white shadow-2xl ${currentTheme.borderColor} border relative overflow-hidden space-y-4 transition-all duration-500`}>
        
        {/* Halos de luz ambiental con animación de respiración/pulsación */}
        <div className={`absolute -left-12 -top-12 w-72 h-72 rounded-full ${currentTheme.glowColor} blur-3xl pointer-events-none animate-pulse`} style={{ animationDuration: '4s' }} />
        <div className={`absolute right-1/4 -bottom-10 w-80 h-80 rounded-full ${currentTheme.glowColor} blur-3xl pointer-events-none animate-pulse`} style={{ animationDuration: '6s' }} />
        
        {/* Rayo de luz diagonal sutil en movimiento */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none opacity-40 -skew-x-12 animate-[shimmer_8s_infinite]" />

        {/* Vector Data Stream & Crystalline Analytics Overlay (Representación de Reportes con Movimiento Activo) */}
        <svg
          className="absolute right-0 top-0 h-full w-full sm:w-3/4 md:w-3/5 lg:w-1/2 pointer-events-none select-none transition-all duration-500"
          viewBox="0 0 600 200"
          preserveAspectRatio="xMaxYMid slice"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="polyGradDynamic1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={currentTheme.poly1} stopOpacity="0.65" />
              <stop offset="100%" stopColor={currentTheme.poly2} stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="polyGradDynamic2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={currentTheme.poly3} stopOpacity="0.75" />
              <stop offset="100%" stopColor={currentTheme.poly4} stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="polyGradDynamic3" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={currentTheme.poly1} stopOpacity="0.45" />
              <stop offset="100%" stopColor={currentTheme.poly2} stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="polyGradDynamic4" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor={currentTheme.poly3} stopOpacity="0.85" />
              <stop offset="100%" stopColor={currentTheme.poly4} stopOpacity="0.98" />
            </linearGradient>
            <linearGradient id="chartAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={currentTheme.poly1} stopOpacity="0.25" />
              <stop offset="100%" stopColor={currentTheme.poly2} stopOpacity="0.0" />
            </linearGradient>
            <radialGradient id="nodeGlowDynamic" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={currentTheme.nodeColor} stopOpacity="1" />
              <stop offset="100%" stopColor={currentTheme.poly2} stopOpacity="0.2" />
            </radialGradient>
            <filter id="dataGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Cuadrícula sutil de métricas y ejes analíticos de reportes */}
          <g stroke="white" strokeOpacity="0.06" strokeWidth="1" strokeDasharray="3 3">
            <line x1="180" y1="50" x2="560" y2="50" />
            <line x1="180" y1="100" x2="560" y2="100" />
            <line x1="180" y1="150" x2="560" y2="150" />
            <line x1="260" y1="30" x2="260" y2="180" />
            <line x1="360" y1="30" x2="360" y2="180" />
            <line x1="460" y1="30" x2="460" y2="180" />
          </g>

          {/* Área de tendencia ascendente del reporte */}
          <path
            d="M 180,165 Q 260,175 330,120 T 430,90 T 520,38 L 520,200 L 180,200 Z"
            fill="url(#chartAreaGrad)"
          />

          {/* Línea de base de flujo de datos punteada con animación de desplazamiento */}
          <path
            d="M 180,165 Q 260,175 330,120 T 430,90 T 520,38"
            stroke={currentTheme.nodeColor}
            strokeWidth="1.5"
            strokeOpacity="0.75"
            strokeDasharray="6 4"
            fill="none"
            strokeLinecap="round"
          >
            <animate attributeName="stroke-dashoffset" from="40" to="0" dur="2s" repeatCount="indefinite" />
          </path>

          {/* Líneas auxiliares de interconexión con los cristales */}
          <g stroke={currentTheme.nodeColor} strokeWidth="1.2" strokeOpacity="0.45" strokeLinecap="round">
            <line x1="240" y1="170" x2="330" y2="120" />
            <line x1="330" y1="120" x2="430" y2="90" />
            <line x1="330" y1="120" x2="410" y2="155" />
            <line x1="430" y1="90" x2="500" y2="135" />
            <line x1="430" y1="90" x2="520" y2="38" />
            <line x1="410" y1="155" x2="500" y2="135" />
            <line x1="500" y1="135" x2="550" y2="175" />
          </g>

          {/* Paquetes de datos luminosos viajando a través de la curva de reportes */}
          <circle r="3.5" fill="#ffffff" filter="url(#dataGlow)">
            <animateMotion
              path="M 180,165 Q 260,175 330,120 T 430,90 T 520,38"
              dur="3s"
              repeatCount="indefinite"
            />
          </circle>
          <circle r="2.5" fill={currentTheme.nodeColor} filter="url(#dataGlow)">
            <animateMotion
              path="M 240,170 L 330,120 L 410,155 L 500,135 L 550,175"
              dur="4.2s"
              repeatCount="indefinite"
            />
          </circle>
          <circle r="2.5" fill="#ffffff" filter="url(#dataGlow)">
            <animateMotion
              path="M 330,120 L 430,90 L 500,135"
              dur="2.5s"
              repeatCount="indefinite"
            />
          </circle>

          {/* Anillos de radar pulsantes en los puntos de inflexión de métricas */}
          <circle cx="240" cy="170" r="9" stroke={currentTheme.nodeColor} strokeWidth="1" fill="none" opacity="0.4" className="animate-ping origin-center" style={{ transformOrigin: '240px 170px', animationDuration: '3.2s' }} />
          <circle cx="330" cy="120" r="11" stroke={currentTheme.nodeColor} strokeWidth="1" fill="none" opacity="0.4" className="animate-ping origin-center" style={{ transformOrigin: '330px 120px', animationDuration: '4s' }} />
          <circle cx="430" cy="90" r="12" stroke={currentTheme.nodeColor} strokeWidth="1.2" fill="none" opacity="0.45" className="animate-ping origin-center" style={{ transformOrigin: '430px 90px', animationDuration: '2.8s' }} />
          <circle cx="520" cy="38" r="10" stroke={currentTheme.nodeColor} strokeWidth="1" fill="none" opacity="0.5" className="animate-ping origin-center" style={{ transformOrigin: '520px 38px', animationDuration: '3.6s' }} />

          {/* Nodos de datos métricos fijos con brillo */}
          <circle cx="240" cy="170" r="3.5" fill="url(#nodeGlowDynamic)" />
          <circle cx="330" cy="120" r="4.5" fill={currentTheme.nodeColor} />
          <circle cx="410" cy="155" r="3.5" fill={currentTheme.nodeColor} opacity="0.8" />
          <circle cx="430" cy="90" r="5" fill="#ffffff" filter="url(#dataGlow)" />
          <circle cx="500" cy="135" r="4" fill={currentTheme.nodeColor} />
          <circle cx="520" cy="38" r="5" fill="#ffffff" filter="url(#dataGlow)" />

          {/* Cristales poligonales 3D con degradados dinámicos por categoría */}
          <polygon points="460,0 540,0 500,60 430,30" fill="url(#polyGradDynamic1)" opacity="0.65" />
          <polygon points="500,60 600,30 600,120 520,80" fill="url(#polyGradDynamic2)" opacity="0.85" />
          <polygon points="520,80 600,120 600,200 500,155" fill="url(#polyGradDynamic3)" opacity="0.75" />
          <polygon points="500,155 600,200 540,200 460,200" fill="url(#polyGradDynamic4)" opacity="0.92" />
          <polygon points="430,30 500,60 520,80 420,125" fill="url(#polyGradDynamic1)" opacity="0.8" />
          <polygon points="420,125 520,80 500,155 460,200" fill="url(#polyGradDynamic2)" opacity="0.85" />
        </svg>

        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 relative z-10">
          <div className="flex flex-col md:flex-row md:items-center gap-5">
            <div className="flex items-start space-x-4">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg ${currentTheme.iconBg} transition-all duration-500 transform hover:scale-105`}>
                <HeaderIcon size={28} />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center space-x-2">
                  <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight drop-shadow-sm transition-all duration-300">
                    {activeCategoryName}
                  </h1>
                </div>
                <p className="text-xs text-white/85 font-normal leading-relaxed">
                  Reporte ejecutivo de rendimiento comercial, rotación por<br className="hidden sm:inline" />
                  variaciones (talla/color), utilidad neta y salud de stock en tiempo real.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/70 pt-0.5">
                  <span>Período: <strong className="text-white font-bold">{data.periodo?.label || 'Este Mes'}</strong></span>
                  <span>•</span>
                  <span>Moneda: <strong className={`${currentTheme.accentColor} font-bold`}>{data.moneda || 'Bs'}</strong></span>
                  <span>•</span>
                  <span>Productos en reporte: <strong className="text-white font-bold">{kpis.productos_activos?.valor} prod.</strong></span>
                </div>
              </div>
            </div>

            {/* Quick Stat Box Header ubicado justo al lado de las letras */}
            <div className="shrink-0 self-start md:self-center md:ml-2">
              <div className={`${currentTheme.statBg} backdrop-blur-md px-4 py-2.5 rounded-2xl border shadow-xl text-left transition-all duration-500 hover:brightness-110`}>
                <span className="text-[10px] text-white/80 font-bold uppercase tracking-wider block">Productos Con Stock</span>
                <span className="text-base sm:text-lg font-black text-white">{kpis.productos_activos?.valor - kpis.productos_agotados?.valor} prod. disponibles</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. BARRA DE SELECCIÓN DE CATEGORÍA DE INVENTARIO ─────── */}
      <div className="p-3.5 bg-white rounded-2xl border border-neutral-200/80 shadow-2xs space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center space-x-2">
            <Boxes size={16} className="text-indigo-600" />
            <h3 className="text-xs font-extrabold text-neutral-800">
              Categorías de Inventario
            </h3>
            {selectedInventarioId && (
              <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-200/60">
                Categoría seleccionada
              </span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={() => refetch()}
            className="text-xs"
          >
            Actualizar
          </Button>
        </div>

        {/* Chips de Categorías de Inventario */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-thin">
          <button
            onClick={() => { setSelectedInventarioId(null); setCurrentPage(1); }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shrink-0 cursor-pointer ${
              selectedInventarioId === null
                ? 'bg-neutral-900 text-white shadow-sm border border-neutral-900'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-900 border border-neutral-200/80'
            }`}
          >
            <Grid size={13} className={selectedInventarioId === null ? 'text-white' : 'text-neutral-500'} />
            <span>Todas las Categorías</span>
          </button>

          {categoriesList.map((cat) => {
            const isSelected = String(selectedInventarioId) === String(cat.id_inventario);
            const theme = getCategoryTheme(cat.nombre);
            const CatIcon = theme.icon;
            return (
              <button
                key={cat.id_inventario}
                onClick={() => { setSelectedInventarioId(cat.id_inventario); setCurrentPage(1); }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-600'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-900 border border-neutral-200/80'
                }`}
              >
                <CatIcon size={13} className={isSelected ? 'text-white' : 'text-neutral-500'} />
                <span>{cat.nombre}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 1. CARDS KPIS UNIFICADAS CON EL NUEVO DISEÑO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 items-stretch">
        
        {/* Ganancia de Productos */}
        <KpiCard
          title="Ganancia Catálogo"
          value={formatBs(kpis.utilidad_total.valor)}
          subtext="Utilidad bruta del catálogo"
          period="Período seleccionado"
          trend={kpis.utilidad_total.variacion_pct !== null && kpis.utilidad_total.variacion_pct !== undefined ? Number(kpis.utilidad_total.variacion_pct) : null}
          sparkColor="emerald"
          infoTooltip="Utilidad bruta del catálogo (precio de venta menos costo, sin descontar gastos operativos)."
          icon={DollarSign}
          iconClassName="bg-emerald-50 text-emerald-600 border border-emerald-100"
          sparkData={sparkUtilidad}
          formatSparkValue={(val) => formatBs(val)}
        />

        {/* Ventas Catálogo */}
        <KpiCard
          title="Ventas Catálogo"
          value={formatBs(kpis.ingresos_totales?.valor ?? 0)}
          subtext="Total facturado por inventario"
          period={kpis.ingresos_totales?.variacion_anual_pct !== undefined && kpis.ingresos_totales?.variacion_anual_pct !== null ? `${kpis.ingresos_totales.variacion_anual_pct >= 0 ? '+' : ''}${kpis.ingresos_totales.variacion_anual_pct}% vs año ant.` : 'Período seleccionado'}
          trend={kpis.ingresos_totales?.variacion_pct !== null && kpis.ingresos_totales?.variacion_pct !== undefined ? Number(kpis.ingresos_totales.variacion_pct) : null}
          sparkColor="blue"
          infoTooltip="Monto total cobrado por la venta de prendas en el período seleccionado."
          icon={ShoppingBag}
          iconClassName="bg-blue-50 text-blue-600 border border-blue-100"
          sparkData={sparkVentas}
          formatSparkValue={(val) => formatBs(val)}
        />

        {/* % Ganancia */}
        <KpiCard
          title="% Ganancia"
          value={formatPct(kpis.margen_ponderado.valor)}
          subtext="Margen comercial ponderado"
          period="Período seleccionado"
          trend={kpis.margen_ponderado.variacion_pct !== null && kpis.margen_ponderado.variacion_pct !== undefined ? Number(kpis.margen_ponderado.variacion_pct) : null}
          sparkColor="purple"
          infoTooltip="Porcentaje de utilidad respecto al valor de los ingresos por venta."
          icon={Award}
          iconClassName="bg-purple-50 text-purple-600 border border-purple-100"
          sparkData={sparkMargen}
          formatSparkValue={(val) => `${Number(val).toFixed(1)}%`}
        />

        {/* Modelos */}
        <KpiCard
          title="Modelos Activos"
          value={`${kpis.productos_activos.valor} prod.`}
          subtext="Variantes activas de catálogo"
          period="Catálogo activo"
          trend={kpis.productos_activos.variacion_pct !== null && kpis.productos_activos.variacion_pct !== undefined ? Number(kpis.productos_activos.variacion_pct) : null}
          sparkColor="cyan"
          infoTooltip="Cantidad total de productos registrados activos en la base de datos."
          icon={Package}
          iconClassName="bg-cyan-50 text-cyan-600 border border-cyan-100"
          sparkData={sparkModelos}
          formatSparkValue={(val) => `${val} prod.`}
        />

        {/* Stock Crítico */}
        <KpiCard
          title="Stock Crítico"
          value={`${kpis.stock_bajo?.valor ?? kpis.productos_agotados?.valor ?? 0} críticos`}
          subtext={`${kpis.productos_agotados?.valor ?? 0} sin stock disponible`}
          period="En tiempo real"
          trend={(kpis.stock_bajo?.valor ?? 0) > 0 ? -(kpis.stock_bajo?.valor ?? 0) : 0}
          trendType={(kpis.stock_bajo?.valor ?? 0) > 0 ? 'negative' : 'positive'}
          sparkColor="amber"
          infoTooltip="Prendas y variantes cuyo inventario disponible está por debajo del stock mínimo sugerido."
          icon={(kpis.stock_bajo?.valor ?? 0) > 0 ? AlertTriangle : CheckCircle2}
          iconClassName={(kpis.stock_bajo?.valor ?? 0) > 0 ? 'bg-amber-50 text-amber-600 border border-amber-200' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'}
          sparkData={sparkStockCritico}
          formatSparkValue={(val) => `${val} críticos`}
        />
      </div>

      {/* ── 2. ADVERTENCIA: UNIDADES VENDIDAS SIN COSTO REGISTRADO ─────────────────── */}
      {kpis.salud_costeo?.unidades_sin_costo > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 text-amber-900 text-xs font-semibold flex items-center space-x-3 shadow-2xs">
          <AlertTriangle size={18} className="text-amber-600 shrink-0" />
          <div>
            <span className="font-extrabold text-amber-950 block">
              ⚠️ {kpis.salud_costeo.unidades_sin_costo} {kpis.salud_costeo.unidades_sin_costo === 1 ? 'unidad vendida' : 'unidades vendidas'} sin costo registrado en este período
            </span>
            <span className="text-[11px] text-amber-800 font-medium">
              Su utilidad se contabiliza como cero y el margen comercial real puede ser mayor al mostrado.
            </span>
          </div>
        </div>
      )}

      {/* ── 3. DISTRIBUCIÓN TALLA Y COLOR & TOP PRODUCTOS ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Bloque Izquierda: Tallas y Colores (1 col) */}
        <div className="space-y-4">

          {/* Tarjeta Tallas */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3">
            <div className="border-b border-neutral-100 pb-2 flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-neutral-800 flex items-center space-x-2">
                <Shirt size={14} className="text-indigo-500" />
                <span>Distribución por Talla</span>
              </h4>
              <span className="text-[10px] font-bold text-neutral-400">
                {donuts.distribucion_talla_color?.tallas?.reduce((acc, i) => acc + i.count, 0)} unidades
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {donuts.distribucion_talla_color?.tallas?.map((t, idx) => (
                <div key={idx} className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-neutral-50 border border-neutral-200/80 text-xs font-semibold text-neutral-700 hover:border-indigo-300 transition-colors">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
                  <span className="font-extrabold text-neutral-800">{t.label}</span>
                  <span className="text-[10px] text-neutral-400 font-bold">({t.count})</span>
                </div>
              ))}
            </div>
          </div>

          {/* Tarjeta Colores */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3">
            <div className="border-b border-neutral-100 pb-2 flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-neutral-800 flex items-center space-x-2">
                <Sparkles size={14} className="text-purple-500" />
                <span>Distribución por Color</span>
              </h4>
              <span className="text-[10px] font-bold text-neutral-400">
                {donuts.distribucion_talla_color?.colores?.reduce((acc, i) => acc + i.count, 0)} und. ({rawColoresList.length} colores)
              </span>
            </div>

            {paginatedColores.length === 0 ? (
              <p className="text-[11px] text-neutral-400 italic py-2">Sin datos de color registrados.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {paginatedColores.map((c, idx) => (
                  <div key={idx} className="flex items-center space-x-2 p-2 rounded-xl bg-neutral-50 border border-neutral-200/80 text-xs text-neutral-700 hover:border-purple-200 transition-colors">
                    <span 
                      className="w-4 h-4 rounded-full border border-neutral-300 shadow-2xs shrink-0" 
                      style={{ backgroundColor: c.color_hex || c.color }} 
                    />
                    <div className="truncate">
                      <span className="font-bold text-neutral-800 block truncate">{c.label}</span>
                      <span className="text-[10px] text-neutral-400 font-semibold">{c.count} und. ({formatPct(c.percent, 1)})</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Paginación Local de Colores */}
            {totalColorPages > 1 && (
              <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px]">
                <span className="text-[10px] text-neutral-400 font-bold">
                  Pág. {safeColorPage} de {totalColorPages}
                </span>
                <div className="flex items-center space-x-1">
                  <button
                    onClick={() => setColorPage(prev => Math.max(1, prev - 1))}
                    disabled={safeColorPage <= 1}
                    className="p-1 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Página anterior"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    onClick={() => setColorPage(prev => Math.min(totalColorPages, prev + 1))}
                    disabled={safeColorPage >= totalColorPages}
                    className="p-1 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Página siguiente"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* Bloque Derecha: Componente Premium Top Productos Más Demandados (2 cols) */}
        <TopProductosDemandadosCard
          data={currentTopList}
          title="TOP PRODUCTOS MÁS DEMANDADOS"
          subtitle="Ranking por ingresos acumulados en el período (Ventas + Alquileres)"
          moneda="Bs"
          className="lg:col-span-2"
        />

      </div>

      {/* ── 4. ALERTAS DE STOCK DE PRODUCTOS ─────────────────────────────────── */}
      {alertas_stock && alertas_stock.length > 0 && (
        <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-amber-900 flex items-center space-x-2">
              <AlertTriangle size={16} className="text-amber-600" />
              <span>Alertas de Stock ({alertas_stock.length} productos bajo mínimo o agotados)</span>
            </h3>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full border border-amber-300/50">
              Atención requerida
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {alertas_stock.map((al) => {
              const isAgotado = al.estado_stock === 'agotado';
              return (
                <div key={al.id_producto} className="p-3 bg-white rounded-xl border border-neutral-200/80 shadow-2xs flex items-center space-x-3">
                  <ProductThumbnail src={al.thumbnail_url} alt={al.nombre} className="w-10 h-10 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-extrabold text-neutral-800 truncate">{al.nombre}</h4>
                    <p className="text-[10px] text-neutral-400 truncate">
                      {al.categoria?.nombre || (typeof al.categoria === 'string' ? al.categoria : 'General')}
                    </p>
                    <div className="flex items-center justify-between mt-1">
                      <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-md ${
                        isAgotado ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {isAgotado ? 'Agotado' : 'Stock Bajo'}
                      </span>
                      <span className="text-[10px] font-bold text-neutral-600">
                        {al.stock_actual} / {al.stock_minimo}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 5. TABLA PAGINADA: CATÁLOGO DE PRODUCTOS ─────────────────────────── */}
      <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-4">
        
        {/* Header de Tabla + Filtros Conectados */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-neutral-800 flex items-center space-x-2">
              <Boxes size={18} className="text-indigo-600" />
              <span>Catálogo de Productos</span>
            </h3>
            <p className="text-xs text-neutral-400 font-medium">Listado detallado con métricas de ventas y variante/pieza expandible</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            
            {/* Buscador */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={handleSearchChange}
                placeholder="Buscar por nombre o código..."
                className="pl-8 pr-8 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all w-52"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Filtro Tipo Manejo */}
            <select
              value={tipoManejoFilter}
              onChange={handleTipoManejoChange}
              className="py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="todos">Todos los tipos</option>
              <option value="pieza_unica">P. Única</option>
              <option value="stock">Por Stock</option>
            </select>

            {/* Filtro Estado Stock */}
            <select
              value={estadoStockFilter}
              onChange={handleEstadoStockChange}
              className="py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="todos">Todos los stocks</option>
              <option value="normal">Normal</option>
              <option value="bajo">Bajo Mínimo</option>
              <option value="agotado">Agotado</option>
            </select>

            {/* Selector Filas por Página */}
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
              className="py-1.5 px-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value={10}>10 / pág</option>
              <option value={15}>15 / pág</option>
              <option value={25}>25 / pág</option>
              <option value={50}>50 / pág</option>
            </select>


          </div>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto rounded-xl border border-neutral-200/80">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200/80 text-[11px] font-extrabold uppercase text-neutral-500 tracking-wider">
                <th className="py-3 px-3 w-10">#</th>
                <th className="py-3 px-3 w-12">Foto</th>
                <th className="py-3 px-3 cursor-pointer group" onClick={() => handleSort('nombre')}>
                  <div className="flex items-center space-x-1">
                    <span>Producto</span>
                    {renderSortIcon('nombre')}
                  </div>
                </th>
                <th className="py-3 px-3">Categoría / Marca</th>
                <th className="py-3 px-3 cursor-pointer group" onClick={() => handleSort('tipo_manejo')}>
                  <div className="flex items-center space-x-1">
                    <span>Manejo</span>
                    {renderSortIcon('tipo_manejo')}
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer group text-center" onClick={() => handleSort('stock_actual')}>
                  <div className="flex items-center justify-center space-x-1">
                    <span>Stock</span>
                    {renderSortIcon('stock_actual')}
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer group text-right" onClick={() => handleSort('precio_venta')}>
                  <div className="flex items-center justify-end space-x-1">
                    <span>Precio</span>
                    {renderSortIcon('precio_venta')}
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer group text-center" onClick={() => handleSort('unidades_vendidas')}>
                  <div className="flex items-center justify-center space-x-1">
                    <span>Vendidos</span>
                    {renderSortIcon('unidades_vendidas')}
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer group text-right" onClick={() => handleSort('ingresos')}>
                  <div className="flex items-center justify-end space-x-1">
                    <span>Ingresos</span>
                    {renderSortIcon('ingresos')}
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer group text-right" onClick={() => handleSort('utilidad')}>
                  <div className="flex items-center justify-end space-x-1">
                    <span>Utilidad</span>
                    {renderSortIcon('utilidad')}
                  </div>
                </th>
                <th className="py-3 px-3 text-center">Desglose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200/60 text-xs">
              {tabla.data.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8">
                    <EmptyState
                      icon={Boxes}
                      title="No se encontraron productos"
                      description="Intenta cambiar los filtros de búsqueda o el período seleccionado."
                    />
                  </td>
                </tr>
              ) : (
                tabla.data.map((prod, index) => {
                  const isExpanded = !!expandedRows[prod.id_producto];
                  const isAgotado  = prod.estado_stock === 'agotado';
                  const isBajo     = prod.estado_stock === 'bajo';

                  return (
                    <React.Fragment key={prod.id_producto}>
                      <tr className="hover:bg-neutral-50/80 transition-colors group">
                        
                        <td className="py-3 px-3 font-semibold text-neutral-400 text-[11px]">
                          {((tabla.meta?.current_page ?? tabla.meta?.page ?? 1) - 1) * (tabla.meta?.per_page ?? pageSize) + index + 1}
                        </td>


                        <td className="py-3 px-3">
                          <ProductThumbnail src={prod.thumbnail_url} alt={prod.nombre} />
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-extrabold text-neutral-800">{prod.nombre}</div>
                          <div className="text-[10px] font-mono text-neutral-400">{prod.codigo_barras || 'Sin código'}</div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-semibold text-neutral-700">
                            {prod.categoria?.nombre || (typeof prod.categoria === 'string' ? prod.categoria : 'General')}
                          </div>
                          <div className="text-[10px] text-neutral-400">
                            {prod.subcategoria && prod.subcategoria !== (prod.categoria?.nombre || prod.categoria) ? `${prod.subcategoria} • ` : ''}
                            {prod.marca?.nombre || (typeof prod.marca === 'string' ? prod.marca : 'General')}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className={`inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            prod.tipo_manejo === 'pieza_unica'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200/50'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200/50'
                          }`}>
                            {prod.tipo_manejo === 'pieza_unica' ? 'P. Única' : 'Por Stock'}
                          </span>
                        </td>

                        {/* Stock con Barra Visual */}
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className={`font-black text-xs ${
                              isAgotado ? 'text-rose-600' : isBajo ? 'text-amber-600' : 'text-emerald-600'
                            }`}>
                              {prod.stock_actual}
                            </span>
                            <span className="text-[9px] text-neutral-400 font-semibold">Min: {prod.stock_minimo}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-extrabold text-neutral-800">
                          <div>{formatBs(prod.precio_venta)}</div>
                          {prod.tipo_manejo === 'pieza_unica' && Number(prod.precio_alquiler || 0) > 0 && (
                            <div className="text-[10px] text-purple-600 font-bold">Alq: {formatBs(prod.precio_alquiler)}</div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center font-bold text-neutral-700">
                          {prod.unidades_vendidas}
                        </td>

                        <td className="py-3 px-3 text-right font-black text-neutral-800">
                          <div>{formatBs(prod.ingresos)}</div>
                          {Number(prod.ingresos_alquiler || 0) > 0 && (
                            <div className="text-[9px] text-purple-600 font-semibold">Alq: {formatBs(prod.ingresos_alquiler)}</div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-black text-teal-700">
                          {formatBs(prod.utilidad)}
                          <span className="text-[10px] font-bold text-neutral-400 block flex items-center justify-end gap-1">
                            {formatPct(prod.margen_pct)}
                            {prod.margen_confiable === false && (
                              <span title="Margen calculado con unidades sin costo cargado">
                                <AlertTriangle size={10} className="text-amber-500" />
                              </span>
                            )}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => toggleRowExpanded(prod.id_producto)}
                            className="p-1.5 rounded-lg bg-neutral-100 hover:bg-indigo-50 text-neutral-600 hover:text-indigo-600 transition-colors inline-flex items-center space-x-1 text-[11px] font-bold"
                          >
                            <span>{prod.variantes_piezas?.length ?? 0}</span>
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>
                        </td>

                      </tr>

                      {/* Fila Expandible con el Desglose */}
                      {isExpanded && (
                        <tr className="bg-indigo-50/30">
                          <td colSpan={11} className="p-4 border-b border-indigo-100">
                            <div className="space-y-2">
                              <h5 className="text-xs font-extrabold text-indigo-900 flex items-center space-x-2">
                                <Layers size={14} className="text-indigo-600" />
                                <span>Desglose de {prod.tipo_manejo === 'pieza_unica' ? 'Piezas Únicas' : 'Variantes por Stock'}</span>
                              </h5>

                              <div className="overflow-x-auto bg-white rounded-xl border border-indigo-100 p-2 shadow-2xs">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="text-[10px] font-bold uppercase text-neutral-400 border-b border-neutral-100 pb-1">
                                      <th className="p-2">ID / SKU</th>
                                      <th className="p-2">Código Barras</th>
                                      <th className="p-2">Talla</th>
                                      <th className="p-2">Color</th>
                                      {prod.tipo_manejo === 'pieza_unica' ? (
                                        <>
                                          <th className="p-2">Estado</th>
                                          <th className="p-2 text-right">Precio Venta</th>
                                          <th className="p-2 text-right">Precio Alquiler</th>
                                        </>
                                      ) : (
                                        <>
                                          <th className="p-2 text-center">Stock Actual</th>
                                          <th className="p-2 text-right">Precio Venta</th>
                                        </>
                                      )}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-neutral-100">
                                    {prod.variantes_piezas?.map((subItem) => (
                                      <tr key={subItem.id} className="hover:bg-neutral-50">
                                        <td className="p-2 font-mono font-semibold text-neutral-600">#{subItem.id}</td>
                                        <td className="p-2 font-mono text-neutral-500">{subItem.codigo_barra || 'N/A'}</td>
                                        <td className="p-2 font-bold text-neutral-800">{subItem.talla}</td>
                                        <td className="p-2">
                                          <div className="flex items-center space-x-1.5">
                                            {subItem.codigo_hex && (
                                              <span className="w-3 h-3 rounded-full border border-neutral-300" style={{ backgroundColor: subItem.codigo_hex }} />
                                            )}
                                            <span className="font-semibold text-neutral-700">{subItem.color}</span>
                                          </div>
                                        </td>

                                        {prod.tipo_manejo === 'pieza_unica' ? (
                                          <>
                                            <td className="p-2">
                                              <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                subItem.estado === 'disponible' ? 'bg-emerald-50 text-emerald-700' :
                                                subItem.estado === 'vendida' ? 'bg-neutral-100 text-neutral-600' :
                                                subItem.estado === 'alquilada' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                                              }`}>
                                                {subItem.estado_label}
                                              </span>
                                            </td>
                                            <td className="p-2 text-right font-bold text-neutral-800">{formatBs(subItem.precio_venta)}</td>
                                            <td className="p-2 text-right font-bold text-indigo-600">{formatBs(subItem.precio_alquiler)}</td>
                                          </>
                                        ) : (
                                          <>
                                            <td className="p-2 text-center font-black text-neutral-800">{subItem.stock_actual}</td>
                                            <td className="p-2 text-right font-bold text-neutral-800">{formatBs(subItem.precio_venta)}</td>
                                          </>
                                        )}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación Backend */}
        {tabla.meta && (
          <Pagination
            currentPage={tabla.meta.current_page ?? tabla.meta.page ?? 1}
            totalPages={tabla.meta.last_page ?? 1}
            totalItems={tabla.meta.total ?? 0}
            pageSize={tabla.meta.per_page ?? pageSize}
            onPageChange={(p) => setCurrentPage(p)}
          />
        )}


      </div>

    </div>
  );
};

export default ProductosTab;