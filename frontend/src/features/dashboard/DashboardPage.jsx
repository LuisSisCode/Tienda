import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/http/api';
import { formatBs } from '../../lib/currency';
import Card from '../../shared/ui/Card';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import {
  ShoppingBag,
  CalendarClock,
  Wallet,
  PackageSearch,
  PlusCircle,
  ArrowUpRight,
  ArrowDownRight,
  Gem,
  BarChart3,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Shirt,
} from 'lucide-react';
import KpiCard from '../../shared/ui/KpiCard';

// ─── Tokens de marca American Gianna ─────────────────────────────────────────
const BRAND = {
  primary: '#E31E27',
  primaryDk: '#B2151B',
  primaryHv: '#DA2128',
  ink: '#1A1A1A',   // negro de marca para variante neutral
  inkMid: '#404040',   // gris oscuro de marca
};

// Componente seguro de imagen con fallback para evitar mutaciones directas del DOM
const ProductThumb = ({ src, alt, className, fallback }) => {
  const [hasError, setHasError] = useState(false);
  if (!src || hasError) return fallback;
  return (
    <img
      src={src}
      alt={alt || 'Producto'}
      className={className}
      onError={() => setHasError(true)}
    />
  );
};

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = Boolean(
    user?.is_admin ||
    user?.roles?.some(r => {
      const name = (typeof r === 'string' ? r : (r?.nombre || r?.nombre_rol || '')).toLowerCase();
      return name === 'administrador' || name === 'admin';
    })
  );

  const [kpis, setKpis] = useState({
    ventas_hoy: 'Bs 0.00',
    ventas_hoy_monto: 0,
    ventas_hoy_cantidad: 0,
    ventas_hoy_prendas: 0,
    ventas_hoy_sparkline: [],
    ingresos_mes: 'Bs 0.00',
    ingresos_mes_monto: 0,
    ingresos_mes_sparkline: [],
    alquileres_activos: '0 prendas',
    alquileres_activos_cantidad: 0,
    prendas_alquiladas_activas: 0,
    alquileres_sparkline: [],
    bajo_stock: '0 artículos',
    bajo_stock_count: 0,
    bajo_stock_sparkline: [],
  });

  const [kpiMeta, setKpiMeta] = useState({
    variacion_ventas_hoy: null,
    variacion_ingresos_mes: null,
    variacion_alquileres: null,
  });

  const [trends, setTrends] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [topProductsError, setTopProductsError] = useState(false);

  const [greeting, setGreeting] = useState('Hola');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const isMounted = React.useRef(true);

  useEffect(() => {
    isMounted.current = true;
    const h = new Date().getHours();
    setGreeting(h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches');
    fetchDashboardData();
    return () => {
      isMounted.current = false;
    };
  }, []);

  const fetchDashboardData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    if (isSilent) setRefreshing(true);
    setError(null);
    setTopProductsError(false);

    try {
      const resp = await api.reportes.getDashboard();
      if (!isMounted.current) return;
      if (resp.data?.success) {
        const d = resp.data.data;

        setKpis({
          ventas_hoy: d.ventas_hoy || 'Bs 0.00',
          ventas_hoy_monto: Number(d.ventas_hoy_monto || 0),
          ventas_hoy_cantidad: Number(d.ventas_hoy_cantidad || 0),
          ventas_hoy_prendas: Number(d.ventas_hoy_prendas || 0),
          ventas_hoy_sparkline: Array.isArray(d.ventas_hoy_sparkline) ? d.ventas_hoy_sparkline : [],

          ingresos_mes: d.ingresos_mes || 'Bs 0.00',
          ingresos_mes_monto: Number(d.ingresos_mes_monto || 0),
          ingresos_mes_sparkline: Array.isArray(d.ingresos_mes_sparkline) ? d.ingresos_mes_sparkline : [],

          alquileres_activos: d.alquileres_activos || '0 prendas',
          alquileres_activos_cantidad: Number(d.alquileres_activos_cantidad || 0),
          prendas_alquiladas_activas: Number(d.prendas_alquiladas_activas || 0),
          alquileres_sparkline: Array.isArray(d.alquileres_sparkline) ? d.alquileres_sparkline : [],

          bajo_stock: d.bajo_stock || '0 artículos',
          bajo_stock_count: Number(d.bajo_stock_count || 0),
          bajo_stock_sparkline: Array.isArray(d.bajo_stock_sparkline) ? d.bajo_stock_sparkline : [],
        });

        setKpiMeta({
          variacion_ventas_hoy: d.variacion_ventas_hoy ?? null,
          variacion_ingresos_mes: d.variacion_ingresos_mes ?? null,
          variacion_alquileres: d.variacion_alquileres ?? null,
        });

        setTrends(d.grafica_semanal ?? []);
        setRecentActivity(d.actividad_reciente ?? []);
        setTopProducts(d.productos_mas_vendidos ?? []);
      }
    } catch (err) {
      if (!isMounted.current) return;
      console.error('Error al cargar datos del Dashboard:', err);
      setError('No se pudieron sincronizar las métricas con el servidor.');
      setTopProductsError(true);
    } finally {
      if (isMounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const bajoStockEsAlerta = kpis.bajo_stock_count > 0;

  const chartData = trends.length > 0 ? trends : [
    { day: 'Dom', sales: 0, rentals: 0 },
    { day: 'Lun', sales: 0, rentals: 0 },
    { day: 'Mar', sales: 0, rentals: 0 },
    { day: 'Mié', sales: 0, rentals: 0 },
    { day: 'Jue', sales: 0, rentals: 0 },
    { day: 'Vie', sales: 0, rentals: 0 },
    { day: 'Sáb', sales: 0, rentals: 0 },
  ];

  const formatImgUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
      return path;
    }
    const cleanPath = path.replace(/^\/+/, '');
    const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
    return `${baseUrl}/${cleanPath}`;
  };

  // Subtítulos 100% dinámicos basados en la BD
  const ventasHoySub = kpis.ventas_hoy_cantidad > 0
    ? `${kpis.ventas_hoy_cantidad} ${kpis.ventas_hoy_cantidad === 1 ? 'venta realizada hoy' : 'ventas realizadas hoy'}`
    : 'Sin ventas registradas hoy';

  const ingresosMesSub = kpiMeta.variacion_ingresos_mes !== null
    ? `${kpiMeta.variacion_ingresos_mes >= 0 ? '+' : ''}${kpiMeta.variacion_ingresos_mes}% vs período anterior`
    : 'Sincronizado con balance mensual';

  const alquileresSub = kpis.prendas_alquiladas_activas > 0
    ? `${kpis.prendas_alquiladas_activas} ${kpis.prendas_alquiladas_activas === 1 ? 'prenda en uso activo' : 'prendas en uso activo'}`
    : (kpis.alquileres_activos_cantidad > 0
      ? `${kpis.alquileres_activos_cantidad} ${kpis.alquileres_activos_cantidad === 1 ? 'alquiler vigente' : 'alquileres vigentes'}`
      : 'Sin alquileres en curso');

  const bajoStockSub = bajoStockEsAlerta
    ? `${kpis.bajo_stock_count} ${kpis.bajo_stock_count === 1 ? 'artículo requiere reposición' : 'artículos requieren reposición'}`
    : 'Inventario en nivel óptimo';

  // Configuración de las tarjetas KPI: Ingresos del Mes es exclusivo para Administrador
  const statsRaw = [
    {
      title: 'Ventas de Hoy',
      value: kpis.ventas_hoy,
      subtext: ventasHoySub,
      period: 'Hoy vs. ayer',
      trend: kpiMeta.variacion_ventas_hoy,
      sparkColor: 'emerald',
      infoTooltip: 'Total acumulado de ventas completadas durante el día actual comparado con el día de ayer.',
      icon: ShoppingBag,
      iconClassName: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
      sparkData: kpis.ventas_hoy_sparkline,
      formatSparkValue: (val) => formatBs(val),
      onClick: () => navigate('/admin/ventas'),
    },
    {
      title: 'Ingresos del Mes',
      value: kpis.ingresos_mes,
      subtext: ingresosMesSub,
      period: 'Mes actual vs. mes anterior',
      trend: kpiMeta.variacion_ingresos_mes,
      sparkColor: 'blue',
      infoTooltip: 'Ingresos consolidados por ventas y alquileres del mes en curso comparados con el mes anterior.',
      icon: Wallet,
      iconClassName: 'bg-blue-50 text-blue-600 border border-blue-100',
      sparkData: kpis.ingresos_mes_sparkline,
      formatSparkValue: (val) => formatBs(val),
      onClick: () => navigate('/admin/finanzas'),
      adminOnly: true,
    },
    {
      title: 'Alquileres Activos',
      value: kpis.alquileres_activos,
      subtext: alquileresSub,
      period: 'Últimos 14 días',
      trend: kpiMeta.variacion_alquileres,
      sparkColor: 'purple',
      infoTooltip: 'Contratos y prendas de alta costura vigentes en posesión de clientes pendientes de devolución.',
      icon: CalendarClock,
      iconClassName: 'bg-purple-50 text-purple-600 border border-purple-100',
      sparkData: kpis.alquileres_sparkline,
      formatSparkValue: (val) => `${val} alquileres`,
      onClick: () => navigate('/admin/alquileres'),
    },
    {
      title: 'Bajo Stock',
      value: kpis.bajo_stock,
      subtext: bajoStockSub,
      period: 'Monitoreo en tiempo real',
      trend: bajoStockEsAlerta ? -kpis.bajo_stock_count : null,
      trendType: bajoStockEsAlerta ? 'negative' : 'positive',
      sparkColor: bajoStockEsAlerta ? 'rose' : 'amber',
      infoTooltip: 'Cantidad de prendas y variantes cuyo stock disponible está por debajo del stock mínimo configurado.',
      icon: bajoStockEsAlerta ? AlertCircle : PackageSearch,
      iconClassName: bajoStockEsAlerta ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-amber-50 text-amber-600 border border-amber-200',
      sparkData: kpis.bajo_stock_sparkline,
      formatSparkValue: (val) => `${val} disponibles`,
      onClick: () => navigate('/admin/inventario'),
    },
  ];

  const stats = statsRaw.filter(s => !s.adminOnly || isAdmin);

  const maxVal = Math.max(...chartData.map(d => (d.sales || 0) + (d.rentals || 0)), 1) * 1.2;

  const getInitials = (nombre) => {
    if (!nombre) return 'AG';
    return nombre.split(' ').slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
  };

  return (
    <div className="space-y-4 font-sans animate-fade-in">

      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white p-4 rounded-2xl border border-neutral-200/80 shadow-xs relative overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 w-1 rounded-l-2xl"
          style={{ background: `linear-gradient(to bottom, ${BRAND.primary}, ${BRAND.primaryDk})` }}
        />
        <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-[0.06] pointer-events-none"
          style={{ background: BRAND.primary }} />

        <div className="flex items-center gap-3 pl-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-black tracking-tight shrink-0 shadow-xs"
            style={{ background: `linear-gradient(135deg, ${BRAND.primary}, ${BRAND.primaryDk})` }}
          >
            {getInitials(user?.nombre)}
          </div>
          <div>
            <h3 className="text-base font-extrabold text-neutral-800 tracking-tight leading-tight">
              {greeting}, {user?.nombre?.split(' ')[0] || 'Gianna'}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-3 md:pl-0">
          <Button
            onClick={() => fetchDashboardData(true)}
            variant="secondary"
            disabled={refreshing || loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer border-neutral-200 hover:bg-neutral-50 rounded-lg"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Sincronizando...' : 'Actualizar'}</span>
          </Button>
          <Button
            onClick={() => navigate('/admin/ventas/pos')}
            variant="secondary"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer rounded-lg"
          >
            <PlusCircle size={14} />
            <span>Nueva Venta</span>
          </Button>
          <Button
            onClick={() => navigate('/admin/alquileres')}
            variant="primary"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer rounded-lg text-white border-0"
            style={{ background: `linear-gradient(135deg, ${BRAND.primary}, ${BRAND.primaryDk})` }}
          >
            <PlusCircle size={14} />
            <span>Nuevo Alquiler</span>
          </Button>
        </div>
      </div>

      {/* ── Banner de error discreto con reintento ── */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-2xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            onClick={() => fetchDashboardData()}
            variant="secondary"
            className="px-2.5 py-1 text-[11px] bg-white border-red-200 text-red-700 hover:bg-red-50"
          >
            Reintentar
          </Button>
        </div>
      )}

      {/* ── Tarjetas KPI Rediseñadas — 100% Dinámicas con Datos Reales ── */}
      <div className={`grid gap-4 ${isAdmin ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 md:grid-cols-3'}`}>
        {stats.map((stat, idx) => (
          <KpiCard
            key={idx}
            title={stat.title}
            value={stat.value}
            subtext={stat.subtext}
            period={stat.period}
            trend={stat.trend}
            trendType={stat.trendType}
            sparkColor={stat.sparkColor}
            infoTooltip={stat.infoTooltip}
            icon={stat.icon}
            iconClassName={stat.iconClassName}
            sparkData={stat.sparkData}
            formatSparkValue={stat.formatSparkValue}
            loading={loading}
            onClick={stat.onClick}
          />
        ))}
      </div>

      {/* ── Gráfica + Actividad Reciente ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Gráfica semanal */}
        {isAdmin && (
          <Card
            title="Ingresos — Últimos 7 días"
            subtitle="Ventas directas y alquileres combinados"
            icon={BarChart3}
            className="lg:col-span-2"

          >
            <div className="h-52 flex flex-col justify-between pt-4">
              {/* overflow-visible permite que el tooltip supere los bordes del contenedor */}
              <div className="flex-1 flex items-end justify-between px-1 sm:px-4 gap-1 overflow-visible">
                {chartData.map((data, idx) => {
                  const salesH = (data.sales / maxVal) * 100;
                  const rentalsH = (data.rentals / maxVal) * 100;
                  // Para barras extremas: el tooltip se centra pero ajusta dirección
                  const tooltipAlign = idx === 0
                    ? 'left-0'
                    : idx === chartData.length - 1
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';
                  return (
                    <div key={idx} className="flex flex-col items-center group flex-1 relative">
                      {/* Tooltip — posicionado sobre la barra puntual, z-20 */}
                      <div
                        className={`absolute bottom-full mb-2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-[9px] py-1.5 px-2.5 rounded-lg font-bold shadow-xl pointer-events-none z-20 whitespace-nowrap ${tooltipAlign}`}
                      >
                        <span className="text-[#E31E27]">▪ Ventas:</span> {formatBs(data.sales)}
                        <span className="mx-1.5 text-neutral-500">|</span>
                        <span className="text-[#a855f7]">▪ Alquileres:</span> {formatBs(data.rentals)}
                      </div>
                      {/* Barra Apilada */}
                      <div className="w-full max-w-[28px] bg-neutral-100 rounded-t-md h-36 flex flex-col justify-end overflow-hidden cursor-pointer shadow-inner">
                        <div
                          style={{ height: `${rentalsH}%`, background: '#8b5cf6' }}
                          className="w-full transition-all duration-500 hover:brightness-110"
                        />
                        <div
                          style={{ height: `${salesH}%`, background: BRAND.primary }}
                          className="w-full transition-all duration-500 group-hover:brightness-110"
                        />
                      </div>
                      <span className="text-[9px] text-neutral-400 font-bold mt-2">{data.day}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-6 border-t border-neutral-100 pt-3 text-[11px] font-semibold text-neutral-500 mt-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-sm inline-block" style={{ background: BRAND.primary }} />
                  Venta Directa
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-sm inline-block" style={{ background: '#8b5cf6' }} />
                  Alquileres
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Actividad Reciente */}
        <Card
          title="Actividad Reciente"
          subtitle="Últimas ventas registradas"
          icon={Shirt}
          className={isAdmin ? '' : 'lg:col-span-3'}
        >
          {/* h-[240px] con máscara de desvanecimiento premium para evitar cortes bruscos de fila en extremos */}
          <div
            className="space-y-1.5 h-[240px] overflow-y-auto pt-2 pb-2 pr-1"
            style={{
              maskImage: 'linear-gradient(to bottom, transparent, white 8px, white calc(100% - 8px), transparent)',
              WebkitMaskImage: 'linear-gradient(to bottom, transparent, white 8px, white calc(100% - 8px), transparent)'
            }}
          >
            {loading ? (
              [1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 animate-pulse">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-2.5 w-28 bg-neutral-100 rounded" />
                    <div className="h-2 w-16 bg-neutral-100 rounded" />
                  </div>
                  <div className="h-3 w-14 bg-neutral-100 rounded" />
                </div>
              ))
            ) : recentActivity.length === 0 ? (
              <p className="text-center text-neutral-400 text-xs py-10 font-medium">
                No hay transacciones registradas recientemente
              </p>
            ) : (
              recentActivity.map((sale, idx) => {
                // ── Badge semántico por estado ──────────────────────────────
                const estado = (sale.estado || 'completada').toLowerCase();
                const STATUS_CONFIG = {
                  completada: {
                    cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                    tachar: false,
                  },
                  activo: {
                    cls: 'bg-blue-50 text-blue-700 border border-blue-200',
                    tachar: false,
                  },
                  devuelto: {
                    cls: 'bg-teal-50 text-teal-700 border border-teal-200',
                    tachar: false,
                  },
                  devuelta: {
                    cls: 'bg-teal-50 text-teal-700 border border-teal-200',
                    tachar: false,
                  },
                  atrasado: {
                    cls: 'bg-rose-50 text-rose-700 border border-rose-200',
                    tachar: false,
                  },
                  cancelado: {
                    cls: 'bg-neutral-100 text-neutral-400 border border-neutral-200',
                    tachar: true,
                  },
                  anulada: {
                    cls: 'bg-neutral-100 text-neutral-400 border border-neutral-200',
                    tachar: true,
                  },
                  revertida: {
                    cls: 'bg-neutral-100 text-neutral-400 border border-neutral-200',
                    tachar: true,
                  },
                  pendiente: {
                    cls: 'bg-amber-50 text-amber-700 border border-amber-200',
                    tachar: false,
                  },
                  parcial: {
                    cls: 'bg-amber-50 text-amber-700 border border-amber-200',
                    tachar: false,
                  },
                };
                const statusStyle = STATUS_CONFIG[estado] || STATUS_CONFIG.completada;

                return (
                  <div
                    key={sale.id || idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl hover:bg-neutral-50 transition-colors border border-transparent hover:border-neutral-100 gap-3 group"
                  >
                    <div className="flex items-start sm:items-center gap-3 overflow-hidden">
                      {/* Miniatura de foto del producto o fallback icon */}
                      <div className="relative shrink-0">
                        <ProductThumb
                          src={formatImgUrl(sale.foto_url)}
                          alt={sale.producto_nombre || 'Prenda'}
                          className="w-11 h-11 rounded-xl object-cover border border-neutral-200 shadow-xs bg-neutral-100"
                          fallback={
                            <div
                              className={`w-11 h-11 rounded-xl flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-xs ${sale.tipo === 'alquiler'
                                ? 'bg-gradient-to-br from-indigo-500 to-purple-700'
                                : 'bg-gradient-to-br from-[#c15c5c] to-[#9b3a3a]'
                                }`}
                            >
                              {sale.tipo === 'alquiler' ? 'ALQ' : 'VTA'}
                            </div>
                          }
                        />
                        {/* Micro badge indicador tipo */}
                        {sale.foto_url && (
                          <span className={`absolute -bottom-1 -right-1 px-1 py-0.2 rounded-md text-[7px] font-black uppercase text-white shadow-xs ${sale.tipo === 'alquiler' ? 'bg-indigo-600' : 'bg-rose-600'
                            }`}>
                            {sale.tipo === 'alquiler' ? 'ALQ' : 'VTA'}
                          </span>
                        )}
                      </div>

                      <div className="overflow-hidden space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-bold text-neutral-800 truncate max-w-[200px] sm:max-w-xs">
                            {sale.producto_nombre || sale.cliente?.nombre || 'Venta en Mostrador'}
                          </p>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${sale.tipo === 'alquiler'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                            {sale.tipo_label || (sale.tipo === 'alquiler' ? 'Alquiler' : 'Venta')}
                          </span>
                          {sale.items_count > 1 && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold bg-neutral-100 text-neutral-600 border border-neutral-200">
                              {sale.items_count} prendas
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-medium flex-wrap">
                          <span className="font-bold text-neutral-700 font-mono">{sale.codigo || `#${String(sale.id_venta || sale.id).padStart(5, '0')}`}</span>
                          <span>•</span>
                          <span>Atendido por: <strong className="text-neutral-700 font-bold">{sale.encargado || sale.usuario || 'Encargado'}</strong></span>
                          <span>•</span>
                          <span>💳 {sale.metodo || 'Efectivo'}</span>
                          <span>•</span>
                          <span>🕒 {sale.fecha}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                      <p className={`text-xs font-extrabold ${statusStyle.tachar
                        ? 'text-neutral-300 line-through'
                        : 'text-neutral-900 font-mono'
                        }`}>
                        {formatBs(sale.total)}
                      </p>
                      {/* Badge semántico — color según estado */}
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wide mt-0.5 ${statusStyle.cls}`}>
                        {estado}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* ── Top Productos ── */}
      {isAdmin && (
        <Card
          title="Artículos con Mayor Rotación"
          subtitle="Productos más vendidos este mes en la boutique"
          icon={Gem}
        >
          {/* Contenedor con overflow-x-auto y padding inferior para que el scroll no tape contenido en pantallas angostas */}
          <div className="overflow-x-auto pb-2">
            {/* min-w-[700px] para asegurar que la tabla mantenga su estructura en laptops de 13" sin colapsar columnas */}
            <table className="w-full min-w-[700px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-100 text-[10px] text-neutral-400 font-bold uppercase tracking-widest">
                  <th className="py-3 px-4 w-10">Puesto</th>
                  <th className="py-3 px-4">Producto</th>
                  <th className="py-3 px-4">Categoría</th>
                  <th className="py-3 px-4 text-center">Uds. Vendidas</th>
                  {/* pr-6 añade holgura suficiente al final de la tabla */}
                  <th className="py-3 pl-4 pr-6 text-right">Total Recaudado</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [1, 2, 3].map((i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4"><div className="w-5 h-5 bg-neutral-100 rounded-full" /></td>
                      <td className="py-3 px-4 flex items-center gap-3">
                        <div className="w-10 h-10 bg-neutral-100 rounded-lg" />
                        <div className="space-y-1"><div className="w-32 h-2.5 bg-neutral-100 rounded" /><div className="w-16 h-2 bg-neutral-100 rounded" /></div>
                      </td>
                      <td className="py-3 px-4"><div className="w-16 h-2.5 bg-neutral-100 rounded" /></td>
                      <td className="py-3 px-4"><div className="w-6 h-2.5 bg-neutral-100 rounded mx-auto" /></td>
                      <td className="py-3 pl-4 pr-6"><div className="w-14 h-2.5 bg-neutral-100 rounded ml-auto" /></td>
                    </tr>
                  ))
                ) : topProductsError ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-red-500 text-xs font-semibold">
                      No se pudieron cargar los productos este mes
                    </td>
                  </tr>
                ) : !Array.isArray(topProducts) || topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-neutral-400 text-xs font-medium">
                      Sin datos de productos este mes
                    </td>
                  </tr>
                ) : (
                  (Array.isArray(topProducts) ? topProducts : []).map((item, idx) => (
                    <tr
                      key={idx}
                      className="border-b border-neutral-50 hover:bg-neutral-50/80 transition-colors font-medium group"
                    >
                      <td className="py-3 px-4">
                        {idx === 0 ? (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-black text-white" style={{ background: BRAND.primary }}>1</span>
                        ) : idx === 1 ? (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-black bg-neutral-200 text-neutral-600">2</span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-black bg-neutral-100 text-neutral-500">{idx + 1}</span>
                        )}
                      </td>
                      {/*
                        Campos reales del backend Laravel (ReporteProductosResource / DB queries):
                          - Nombre del artículo: item.nombre (DB: p.nombre_p as nombre)
                          - Categoría: item.categoria (DB: c.nombre as categoria)
                          - Unidades vendidas: item.unidades_vendidas (DB: SUM(dv.cantidad) as unidades_vendidas)
                          - Recaudación: item.ingresos (DB: SUM(dv.subtotal) as ingresos)
                          - Miniatura: item.thumbnail_url (DB: fp.url as thumbnail_url)
                      */}
                      <td className="py-2.5 px-4 text-neutral-800 font-bold flex items-center gap-3">
                        {/* Miniatura visual del producto para una rápida identificación y escaneo */}
                        <div className="w-10 h-10 rounded-lg border border-neutral-200/60 bg-neutral-50 overflow-hidden flex items-center justify-center shrink-0 shadow-2xs">
                          <ProductThumb
                            src={formatImgUrl(item.thumbnail_url)}
                            alt={item.nombre ?? 'Producto'}
                            className="w-full h-full object-cover"
                            fallback={
                              <div className="w-full h-full flex items-center justify-center text-neutral-400">
                                <Shirt size={16} strokeWidth={1.5} />
                              </div>
                            }
                          />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-neutral-800 leading-tight">
                            {item.nombre ?? item.nombre_p ?? '—'}
                          </p>
                          <p className="text-[9px] text-neutral-400 font-semibold mt-0.5 uppercase tracking-wide">
                            ID: {String(item.id_producto || '').padStart(4, '0')} · {item.tipo_manejo || 'Stock'}
                          </p>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-neutral-100 text-neutral-500 uppercase tracking-wide">
                          {item.categoria ?? item.seccion ?? '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-neutral-600 font-bold">
                        {item.unidades_vendidas ?? item.ventas_count ?? 0}
                      </td>
                      {/* pr-6 para evitar que la última columna quede pegada al borde derecho del card */}
                      <td className="py-3 pl-4 pr-6 text-right font-black text-neutral-800">
                        {formatBs(item.ingresos ?? item.total_recaudado ?? 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

export default DashboardPage;
