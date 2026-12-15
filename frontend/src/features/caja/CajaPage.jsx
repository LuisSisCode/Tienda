import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Vault,
  DollarSign,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  RefreshCw,
  PlusCircle,
  Receipt,
  AlertTriangle,
  FileText,
  Clock,
  User,
  CreditCard,
  History,
  Search,
  Calendar,
  RotateCcw,
  Filter,
  ShoppingCart
} from 'lucide-react';
import CashRegisterIcon from '../../shared/components/icons/CashRegisterIcon';
import Modal from '../../shared/ui/Modal';
import Button from '../../shared/ui/Button';
import Pagination from '../../shared/ui/Pagination';
import api from '../../services/http/api';
import AbrirCajaModal from './_components/AbrirCajaModal';
import MovimientoCajaModal from './_components/MovimientoCajaModal';
import CierreCajaModal from './_components/CierreCajaModal';
import TicketCierreModal from './_components/TicketCierreModal';
import { useAuth } from '../../context/AuthContext';
import cajaCerradaImg from '../../assets/caja-cerrada.png';

const CajaPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const cajaIdFromUrl = searchParams.get('cajaId') || searchParams.get('id');

  const isAdmin       = Boolean(user?.is_admin || user?.roles?.some(r => (typeof r === 'string' ? r : r?.nombre)?.toLowerCase() === 'administrador'));
  const isEncargado   = Boolean(user?.roles?.some(r => (typeof r === 'string' ? r : r?.nombre)?.toLowerCase() === 'encargado'));
  const puedeVerHistorial = isAdmin || isEncargado;

  const [loading, setLoading] = useState(true);
  const [cajaActiva, setCajaActiva] = useState(null); // Resumen data structure from backend
  const [historialCajas, setHistorialCajas] = useState([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [activeTab, setActiveTab] = useState(() => (tabFromUrl === 'historial' || cajaIdFromUrl) ? 'historial' : 'turno');
  const [filtroMovimientos, setFiltroMovimientos] = useState('todos'); // 'todos' | 'entradas' | 'salidas'

  useEffect(() => {
    if (cajaIdFromUrl) {
      if (puedeVerHistorial) {
        setActiveTab('historial');
      }
      handleVerTicketHistorial(cajaIdFromUrl);
    } else if (tabFromUrl === 'historial' && puedeVerHistorial) {
      setActiveTab('historial');
    } else if (tabFromUrl === 'turno') {
      setActiveTab('turno');
    }
  }, [tabFromUrl, cajaIdFromUrl, puedeVerHistorial]);

  // Modals state
  const [openAbrir, setOpenAbrir] = useState(false);
  const [openMovimiento, setOpenMovimiento] = useState(false);
  const [showCajaCerradaModal, setShowCajaCerradaModal] = useState(false);
  const [tipoMovimientoModal, setTipoMovimientoModal] = useState('entrada'); // 'entrada' | 'salida'
  const [openCierre, setOpenCierre] = useState(false);
  const [openTicket, setOpenTicket] = useState(false);
  const [selectedTicketData, setSelectedTicketData] = useState(null);

  const fetchCajaActiva = useCallback(async (signal = undefined) => {
    try {
      setLoading(true);
      const res = await api.ventas.caja.obtenerEstado({ signal });
      if (res.data?.success) {
        setCajaActiva(res.data.data);
      } else {
        setCajaActiva(null);
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED' || err.name === 'AbortError') return;
      setCajaActiva(null);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Estados de paginación y filtros para Historial de Cajas
  const [paginaHistorial, setPaginaHistorial] = useState(1);
  const [perPageHistorial, setPerPageHistorial] = useState(15);
  const [totalPaginasHistorial, setTotalPaginasHistorial] = useState(1);
  const [totalCajasHistorial, setTotalCajasHistorial] = useState(0);

  // Valores de los inputs del formulario (no disparan consulta automática)
  const [filtroFechaDesde, setFiltroFechaDesde] = useState('');
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('');
  const [filtroEstadoCaja, setFiltroEstadoCaja] = useState('');

  // Filtros aplicados efectivamente en la consulta
  const [filtrosAplicados, setFiltrosAplicados] = useState({
    desde: '',
    hasta: '',
    estado: ''
  });

  const fetchHistorial = useCallback(async (
    page = 1,
    perPage = perPageHistorial,
    desde = filtrosAplicados.desde,
    hasta = filtrosAplicados.hasta,
    estado = filtrosAplicados.estado,
    signal = undefined
  ) => {
    try {
      setLoadingHistorial(true);
      const params = {
        page,
        per_page: perPage,
      };
      if (desde) params.desde = desde;
      if (hasta) params.hasta = hasta;
      if (estado) params.estado = estado;

      const res = await api.finanzas.cajas.listar(params, { signal });
      const items = res.data?.data || [];
      const meta = res.data?.meta;

      setHistorialCajas(items);
      if (meta) {
        setPaginaHistorial(meta.current_page || 1);
        setTotalPaginasHistorial(meta.last_page || 1);
        setTotalCajasHistorial(meta.total || items.length);
      } else {
        setPaginaHistorial(1);
        setTotalPaginasHistorial(1);
        setTotalCajasHistorial(items.length);
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED' || err.name === 'AbortError') return;
      console.error('Error fetching historial cajas:', err);
    } finally {
      if (!signal?.aborted) {
        setLoadingHistorial(false);
      }
    }
  }, [perPageHistorial, filtrosAplicados]);

  const handlePageChange = (newPage) => {
    setPaginaHistorial(newPage);
    fetchHistorial(newPage, perPageHistorial, filtrosAplicados.desde, filtrosAplicados.hasta, filtrosAplicados.estado);
  };

  const handlePerPageChange = (newPerPage) => {
    const pSize = Number(newPerPage);
    setPerPageHistorial(pSize);
    setPaginaHistorial(1);
    fetchHistorial(1, pSize, filtrosAplicados.desde, filtrosAplicados.hasta, filtrosAplicados.estado);
  };

  const handleFiltrar = (e) => {
    e?.preventDefault();
    const nuevosFiltros = {
      desde: filtroFechaDesde,
      hasta: filtroFechaHasta,
      estado: filtroEstadoCaja
    };
    setFiltrosAplicados(nuevosFiltros);
    setPaginaHistorial(1);
    fetchHistorial(1, perPageHistorial, filtroFechaDesde, filtroFechaHasta, filtroEstadoCaja);
  };

  const handleLimpiarFiltros = () => {
    setFiltroFechaDesde('');
    setFiltroFechaHasta('');
    setFiltroEstadoCaja('');
    const filtrosVacios = { desde: '', hasta: '', estado: '' };
    setFiltrosAplicados(filtrosVacios);
    setPaginaHistorial(1);
    fetchHistorial(1, perPageHistorial, '', '', '');
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchCajaActiva(controller.signal);
    fetchHistorial(1, 15, '', '', '', controller.signal);

    return () => {
      controller.abort();
    };
  }, [fetchCajaActiva]);

  const handleVerTicketHistorial = async (idCaja) => {
    try {
      const res = await api.ventas.caja.obtenerResumen(idCaja);
      if (res.data?.success) {
        setSelectedTicketData(res.data.data);
        setOpenTicket(true);
      }
    } catch (err) {
      console.error('Error obteniendo ticket de caja:', err);
    }
  };

  const fmt = (v) => Number(v ?? 0).toFixed(2);
  const fmtFecha = (f) => f ? new Date(f).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A';

  const resumen = cajaActiva?.resumen;
  const caja = cajaActiva?.caja;
  const saldoEsperado = resumen?.monto_esperado_efectivo ?? 0;

  // Filtrar movimientos combinados
  const entradas = cajaActiva?.movimientos?.entradas || [];
  const salidas = cajaActiva?.movimientos?.salidas || [];

  const movimientosList = [
    ...entradas.map(m => ({ ...m, tipo: 'entrada' })),
    ...salidas.map(m => ({ ...m, tipo: 'salida' }))
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const movimientosFiltrados = movimientosList.filter(m => {
    if (filtroMovimientos === 'entradas') return m.tipo === 'entrada';
    if (filtroMovimientos === 'salidas') return m.tipo === 'salida';
    return true;
  });

  // Validar si la caja está abierta antes de registrar movimiento manual
  const handleAbrirMovimiento = (tipo) => {
    if (!cajaActiva?.activa) {
      setShowCajaCerradaModal(true);
      return;
    }
    setTipoMovimientoModal(tipo);
    setOpenMovimiento(true);
  };

  const totalFacturado = Number(resumen?.ventas_total ?? 0) + Number(resumen?.alquileres_total ?? 0);
  const totalDigital = Number(resumen?.ventas_transferencia ?? 0) + Number(resumen?.ventas_tarjeta ?? 0) + Number(resumen?.alquileres_transferencia ?? 0);
  const totalFlujo = Number(saldoEsperado) + totalDigital;
  const cantDigital = Number(resumen?.cantidad_ventas_digital ?? 0) + Number(resumen?.cantidad_alquileres_digital ?? 0);
  const totalEntradasFisicas = Number(resumen?.monto_apertura ?? 0) + Number(resumen?.ventas_efectivo ?? 0) + Number(resumen?.alquileres_efectivo ?? 0) + Number(resumen?.entradas_efectivo ?? 0);

  return (
    <div className="space-y-4 pb-12 font-sans">
      {/* ── Page Header & Quick Action Buttons ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-neutral-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#E31E24]/10 text-[#E31E24] rounded-xl border border-[#E31E24]/20 shadow-2xs shrink-0">
            <CashRegisterIcon size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-neutral-900 tracking-tight">Caja</h1>
              {cajaActiva?.activa && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  TURNO #{caja?.id_caja} EN CURSO
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-500 font-medium">Control de efectivo, arqueos y movimientos de turno</p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            onClick={() => { fetchCajaActiva(); fetchHistorial(); }}
            className="p-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl transition-colors cursor-pointer"
            title="Recargar datos"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          {cajaActiva?.activa && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => navigate('/admin/ventas/pos')}
                className="px-3.5 py-1.5 bg-neutral-900 hover:bg-black text-white border border-neutral-700 text-xs font-bold rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                title="Ir al Punto de Venta (POS)"
              >
                <ShoppingCart size={13} strokeWidth={2.2} className="text-[#E31E24]" />
                <span>Punto de Venta (POS)</span>
              </button>
              <button
                onClick={() => handleAbrirMovimiento('entrada')}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
              >
                <ArrowDownLeft size={13} strokeWidth={2.2} />
                <span>+ Ingresar Efectivo</span>
              </button>
              <button
                onClick={() => handleAbrirMovimiento('salida')}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
              >
                <ArrowUpRight size={13} strokeWidth={2.2} />
                <span>- Retirar Efectivo</span>
              </button>
              <button
                onClick={() => setOpenCierre(true)}
                className="relative group overflow-hidden px-4 py-2 bg-neutral-900 hover:bg-black text-white text-xs font-black rounded-xl shadow-md border border-neutral-700/80 transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-2 animate-glow-cierre ring-2 ring-[#E31E24]/30 hover:ring-[#E31E24]/70"
              >
                {/* Continuous Shimmer Light Ray */}
                <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none animate-sweep-light" />
                
                <div className="p-1 rounded-md bg-[#E31E24] text-white flex items-center justify-center shrink-0 group-hover:rotate-12 transition-transform shadow-2xs">
                  <Lock size={12} strokeWidth={2.6} />
                </div>
                <span className="tracking-wide">Cerrar Caja & Arqueo</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Active Shift Section ── */}
      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-neutral-200/80 text-center space-y-3 shadow-2xs">
          <div className="w-8 h-8 border-3 border-[#E31E24] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-neutral-500">Cargando estado actual de caja...</p>
        </div>
      ) : cajaActiva?.activa ? (
        <div className="space-y-3">
          {/* NIVEL 3: Stats Bar Superior con fondo gris sutil degradado */}
          <div className="bg-gradient-to-r from-neutral-50 via-neutral-100/60 to-neutral-50 rounded-2xl border border-neutral-200/80 shadow-2xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-y-2 text-xs">
            <div className="flex flex-wrap items-center divide-x divide-neutral-200/80">
              <div className="pr-3.5 flex items-center gap-1.5">
                <span className="text-neutral-500 font-medium">Facturado Turno:</span>
                <strong className="text-neutral-900 font-black">Bs {fmt(totalFacturado)}</strong>
              </div>
              <div className="px-3.5 flex items-center gap-1.5">
                <span className="text-neutral-500 font-medium">Flujo Total (Gaveta + Banco):</span>
                <strong className="text-neutral-900 font-black">Bs {fmt(totalFlujo)}</strong>
              </div>
              <div className="px-3.5 flex items-center gap-1.5 text-neutral-500">
                <User size={13} className="text-neutral-400" />
                <span>Cajero:</span>
                <strong className="text-neutral-800 font-bold">{caja?.usuario_apertura?.nombre || 'Administrador'}</strong>
              </div>
              <div className="pl-3.5 flex items-center gap-1 text-neutral-400 font-medium">
                <Clock size={13} />
                <span>Apertura: {fmtFecha(caja?.fecha_apertura)}</span>
              </div>
            </div>
          </div>

          {/* NIVEL 1 (HERO) & NIVEL 2 (ENTRADAS / SALIDAS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            
            {/* NIVEL 1 — TARJETA HERO (Esperado en Gaveta con gradiente suave) */}
            <div className="lg:col-span-5 bg-gradient-to-br from-red-50/70 via-white to-rose-50/40 border-2 border-red-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between relative overflow-hidden">
              <div className="absolute right-0 top-0 w-32 h-32 bg-[#E31E24]/5 rounded-full blur-2xl pointer-events-none" />
              
              <div className="flex items-start justify-between gap-2 relative z-10">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-[#E31E24]">
                      Esperado en Gaveta
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#E31E24]/10 text-[#E31E24] border border-[#E31E24]/20">
                      FÍSICO A CONTAR
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 font-medium">
                    Total de efectivo que debe existir físicamente en el cajón
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#E31E24] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Lock size={19} strokeWidth={2.4} />
                </div>
              </div>

              {/* Monto Principal Enorme en Rojo de Marca */}
              <div className="my-3 sm:my-4 relative z-10">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg sm:text-xl font-black text-[#E31E24]/70">Bs</span>
                  <h2 className="text-4xl sm:text-[44px] font-black text-[#E31E24] tracking-tight leading-none">
                    {fmt(saldoEsperado).replace('Bs ', '')}
                  </h2>
                </div>
              </div>

              {/* Fórmula de Cuadre Integrada DENTRO de la tarjeta Hero */}
              <div className="bg-white/90 backdrop-blur-xs border border-red-100 rounded-xl p-3 text-[11px] space-y-1 text-neutral-600 shadow-2xs relative z-10">
                <div className="font-bold text-neutral-700 flex items-center justify-between text-[10px] uppercase tracking-wider">
                  <span>Desglose de Cuadre Físico:</span>
                  <span className="text-[#E31E24] font-black">= Bs {fmt(saldoEsperado)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold pt-0.5 text-neutral-700">
                  <span>Bs {fmt(resumen?.monto_apertura)} <span className="text-neutral-400 font-normal text-[10px]">(Base)</span></span>
                  <span className="text-[#E31E24] font-bold">+</span>
                  <span>Bs {fmt(Number(resumen?.ventas_efectivo ?? 0) + Number(resumen?.alquileres_efectivo ?? 0))} <span className="text-neutral-400 font-normal text-[10px]">(Servicios)</span></span>
                  <span className="text-[#E31E24] font-bold">+</span>
                  <span>Bs {fmt(resumen?.entradas_efectivo)} <span className="text-neutral-400 font-normal text-[10px]">(Garantía)</span></span>
                  <span className="text-[#E31E24] font-bold">-</span>
                  <span>Bs {fmt(resumen?.salidas_efectivo)} <span className="text-neutral-400 font-normal text-[10px]">(Retiro)</span></span>
                </div>
              </div>
            </div>

            {/* NIVEL 2 — BLOQUES AGRUPADOS CON FONDOS PASTEL VIVOS */}
            <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-3">
              
              {/* Bloque 1: Entradas de Efectivo (Fondo Pastel Verde Suave con Gradiente) */}
              <div className="bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 border border-emerald-200/80 rounded-2xl p-3.5 shadow-2xs flex flex-col justify-between space-y-2.5">
                <div className="flex items-center justify-between border-b border-emerald-100/80 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <ArrowDownLeft size={15} strokeWidth={2.4} />
                    </div>
                    <div>
                      <h3 className="text-xs font-black text-emerald-950">Entradas de Efectivo</h3>
                      <span className="text-[10px] text-emerald-700/80 font-medium">Dinero ingresado a gaveta</span>
                    </div>
                  </div>
                  <span className="text-xs font-black text-white bg-emerald-600 px-2.5 py-0.5 rounded-md shadow-2xs">
                    +Bs {fmt(totalEntradasFisicas)}
                  </span>
                </div>

                {/* Lista compacta de Entradas con Chips de Color */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between p-1.5 rounded-xl bg-white/85 hover:bg-white border border-emerald-100/60 shadow-2xs transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                        <Vault size={12} strokeWidth={2.2} />
                      </div>
                      <span className="text-neutral-700 font-semibold">Base Inicial</span>
                      <span className="text-[9px] font-extrabold uppercase bg-neutral-200 text-neutral-700 px-1.5 py-0.2 rounded-md">Fondo</span>
                    </div>
                    <strong className="text-neutral-900 font-black">Bs {fmt(resumen?.monto_apertura)}</strong>
                  </div>

                  <div className="flex items-center justify-between p-1.5 rounded-xl bg-white/85 hover:bg-white border border-emerald-100/60 shadow-2xs transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <DollarSign size={12} strokeWidth={2.4} />
                      </div>
                      <span className="text-neutral-700 font-semibold">Ventas Efectivo</span>
                      <span className="text-[9px] font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-200 px-1.5 py-0.2 rounded-md">
                        {resumen?.cantidad_ventas_efectivo ?? 0} venta(s)
                      </span>
                    </div>
                    <strong className="text-emerald-800 font-black">+Bs {fmt(resumen?.ventas_efectivo)}</strong>
                  </div>

                  <div className="flex items-center justify-between p-1.5 rounded-xl bg-white/85 hover:bg-white border border-emerald-100/60 shadow-2xs transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                        <Clock size={12} strokeWidth={2.4} />
                      </div>
                      <span className="text-neutral-700 font-semibold">Alquileres Efectivo</span>
                      <span className="text-[9px] font-extrabold text-purple-800 bg-purple-100 border border-purple-200 px-1.5 py-0.2 rounded-md">
                        {resumen?.cantidad_alquileres_efectivo ?? 0} contrato(s)
                      </span>
                    </div>
                    <strong className="text-purple-800 font-black">+Bs {fmt(resumen?.alquileres_efectivo)}</strong>
                  </div>

                  <div className="flex items-center justify-between p-1.5 rounded-xl bg-white/85 hover:bg-white border border-emerald-100/60 shadow-2xs transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                        <PlusCircle size={12} strokeWidth={2.4} />
                      </div>
                      <span className="text-neutral-700 font-semibold">Garantías Recibidas</span>
                      <span className="text-[9px] font-extrabold text-teal-800 bg-teal-100 border border-teal-200 px-1.5 py-0.2 rounded-md">Custodia</span>
                    </div>
                    <strong className="text-teal-800 font-black">+Bs {fmt(resumen?.entradas_efectivo)}</strong>
                  </div>
                </div>
              </div>

              {/* Bloque 2: Salidas & Digital (Fondo Pastel Amarillo / Ámbar Suave con Gradiente) */}
              <div className="bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 border border-amber-200/80 rounded-2xl p-3.5 shadow-2xs flex flex-col justify-between space-y-2.5">
                <div className="flex items-center justify-between border-b border-amber-100/80 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <ArrowUpRight size={15} strokeWidth={2.4} />
                    </div>
                    <div>
                      <h3 className="text-xs font-black text-amber-950">Salidas y Cobros Banco</h3>
                      <span className="text-[10px] text-amber-700/80 font-medium">Egresos físicos y pagos QR</span>
                    </div>
                  </div>
                </div>

                {/* Lista compacta de Salidas & Digital con Chips de Color */}
                <div className="space-y-1.5 text-xs">
                  {/* Salidas Físicas */}
                  <div className="p-2 rounded-xl bg-white/90 border border-amber-200/60 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-md bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                          <ArrowUpRight size={12} strokeWidth={2.4} />
                        </div>
                        <span className="text-neutral-800 font-bold">Retiros / Devoluciones</span>
                        <span className="text-[9px] font-black uppercase text-rose-800 bg-rose-100 border border-rose-200 px-1.5 py-0.2 rounded-md">Físico</span>
                      </div>
                      <strong className="text-rose-700 font-black">-Bs {fmt(resumen?.salidas_efectivo)}</strong>
                    </div>
                    <p className="text-[10px] text-neutral-500 pl-6">Dinero entregado al cliente / egresos</p>
                  </div>

                  {/* Cobros Digital / QR */}
                  <div className="p-2 rounded-xl bg-white/90 border border-amber-200/60 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                          <CreditCard size={12} strokeWidth={2.4} />
                        </div>
                        <span className="text-neutral-800 font-bold">Digital / QR / Banco</span>
                        <span className="text-[9px] font-black uppercase text-blue-800 bg-blue-100 border border-blue-200 px-1.5 py-0.2 rounded-md">No físico</span>
                      </div>
                      <strong className="text-blue-700 font-black">Bs {fmt(totalDigital)}</strong>
                    </div>
                    <p className="text-[10px] text-neutral-500 pl-6">
                      {cantDigital} cobro(s) en banco (no entra a gaveta)
                    </p>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      ) : (
        /* ── Hero: Caja Cerrada — Light ── */
        <div className="relative overflow-hidden rounded-3xl shadow-sm border border-neutral-200" style={{background: 'linear-gradient(160deg, #ffffff 0%, #fafafa 50%, #fff5f5 100%)'}}>

          {/* Dot grid — left side */}
          <div className="absolute left-0 top-0 w-48 h-full pointer-events-none opacity-50" style={{
            backgroundImage: 'radial-gradient(circle, rgba(227,30,36,0.12) 1px, transparent 1px)',
            backgroundSize: '18px 18px'
          }} />
          {/* Dot grid — right side */}
          <div className="absolute right-0 top-0 w-48 h-full pointer-events-none opacity-50" style={{
            backgroundImage: 'radial-gradient(circle, rgba(227,30,36,0.12) 1px, transparent 1px)',
            backgroundSize: '18px 18px'
          }} />

          {/* Soft red glow — top center */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-64 pointer-events-none" style={{background: 'radial-gradient(ellipse at 50% 0%, rgba(227,30,36,0.07) 0%, transparent 70%)'}} />

          {/* Soft red wave — bottom right */}
          <div className="absolute bottom-0 right-0 w-72 h-48 pointer-events-none" style={{background: 'radial-gradient(ellipse at 100% 100%, rgba(227,30,36,0.08) 0%, transparent 65%)', borderBottomRightRadius: '1.5rem'}} />

          {/* Accent dots */}
          <div className="absolute top-1/3 left-16 w-2 h-2 rounded-full bg-[#E31E24]/20 pointer-events-none" />
          <div className="absolute top-1/2 right-20 w-1.5 h-1.5 rounded-full bg-[#E31E24]/15 pointer-events-none" />

          {/* Content */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-6 sm:py-7 gap-3.5 max-w-2xl mx-auto">

            {/* Ilustración de Caja Cerrada */}
            <div className="relative flex items-center justify-center">
              <img
                src={cajaCerradaImg}
                alt="Caja sin abrir"
                className="w-40 h-40 sm:w-44 sm:h-44 object-contain drop-shadow-md select-none pointer-events-none"
              />
            </div>

            {/* Label con líneas */}
            <div className="flex items-center justify-center gap-3">
              <div className="w-8 h-px bg-[#E31E24]/30" />
              <span className="text-[10px] font-black tracking-[0.3em] uppercase text-[#E31E24]/60">Estado del Turno</span>
              <div className="w-8 h-px bg-[#E31E24]/30" />
            </div>

            {/* Título */}
            <h2 className="text-3xl sm:text-4xl font-black text-neutral-900 tracking-tight -mt-0.5">
              Caja sin abrir
            </h2>

            {/* Descripción en 2 filas */}
            <p className="text-sm text-neutral-500 leading-snug max-w-md mx-auto -mt-0.5">
              <span className="block">Para registrar ventas, alquileres o movimientos de efectivo,</span>
              <span className="block">
                primero debes iniciar un nuevo turno de caja con el{' '}
                <span className="text-[#E31E24] font-bold">saldo en gaveta.</span>
              </span>
            </p>

            {/* CTA Button ancho */}
            <button
              onClick={() => setOpenAbrir(true)}
              className="relative w-full max-w-sm inline-flex items-center justify-center gap-3 px-7 py-3.5 text-white font-black text-sm sm:text-base rounded-2xl transition-all duration-200 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] cursor-pointer overflow-hidden mt-1"
              style={{
                background: 'linear-gradient(135deg, #E31E24 0%, #c01010 100%)',
                boxShadow: '0 6px 24px rgba(227,30,36,0.35), 0 2px 6px rgba(0,0,0,0.1)'
              }}
            >
              <div className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{background: 'linear-gradient(90deg, transparent 20%, rgba(255,255,255,0.1) 50%, transparent 80%)'}} />
              <div className="p-1.5 rounded-lg bg-white/15">
                <CashRegisterIcon size={18} />
              </div>
              <span>Iniciar Turno de Caja</span>
              <span className="ml-auto text-red-200/70 text-lg font-light">→</span>
            </button>

          </div>
        </div>
      )}


      {/* ── Tabs Navigation ── */}
      <div className="flex items-center gap-2 border-b border-neutral-200 pb-2">
        <button
          onClick={() => setActiveTab('turno')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'turno'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100'
          }`}
        >
          <Receipt size={15} />
          Movimientos del Turno Activo
        </button>
        {puedeVerHistorial && (
          <button
            onClick={() => setActiveTab('historial')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'historial'
                ? 'bg-neutral-900 text-white shadow-sm'
                : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <History size={15} />
            {isAdmin ? 'Historial de Cajas Cerradas' : 'Cierres de Hoy'}
          </button>
        )}
      </div>

      {/* ── TAB 1: MOVIMIENTOS DEL TURNO ── */}
      {activeTab === 'turno' && (
        <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-neutral-900">Historial de Entradas y Retiros Manuales</h3>
              <p className="text-xs text-neutral-500">Movimientos de efectivo registrados fuera de las ventas estándar</p>
            </div>

            {/* Filter buttons */}
            <div className="flex items-center gap-1.5 bg-neutral-100 p-1 rounded-xl">
              <button
                onClick={() => setFiltroMovimientos('todos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filtroMovimientos === 'todos' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Todos ({movimientosList.length})
              </button>
              <button
                onClick={() => setFiltroMovimientos('entradas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filtroMovimientos === 'entradas' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs' : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Ingresos ({entradas.length})
              </button>
              <button
                onClick={() => setFiltroMovimientos('salidas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filtroMovimientos === 'salidas' ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs' : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Retiros ({salidas.length})
              </button>
            </div>
          </div>

          {/* Movimientos Table */}
          {movimientosFiltrados.length === 0 ? (
            <div className="text-center py-12 px-4 border-2 border-dashed border-neutral-200 rounded-2xl bg-neutral-50/50 space-y-3">
              <div className="w-14 h-14 bg-white border border-neutral-200 text-[#E31E24] rounded-2xl flex items-center justify-center mx-auto shadow-2xs">
                <CashRegisterIcon size={26} />
              </div>
              <div className="max-w-sm mx-auto space-y-1">
                <h4 className="text-xs font-bold text-neutral-800 uppercase tracking-wider">Sin ingresos ni retiros manuales registrados</h4>
                <p className="text-[11px] text-neutral-500 font-medium leading-relaxed">
                  Las ventas y alquileres se suman automáticamente. Podés registrar ingresos de efectivo (cambio) o retiros (gastos) en cualquier momento.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  onClick={() => handleAbrirMovimiento('entrada')}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <ArrowDownLeft size={14} strokeWidth={2.2} /> + Ingresar Efectivo
                </button>
                <button
                  onClick={() => handleAbrirMovimiento('salida')}
                  className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <ArrowUpRight size={14} strokeWidth={2.2} /> - Retirar Efectivo
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse" aria-label="Tabla de movimientos del turno">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-400 font-bold uppercase text-[10px] tracking-wider">
                    <th scope="col" className="py-3 px-3">Tipo</th>
                    <th scope="col" className="py-3 px-3">Monto</th>
                    <th scope="col" className="py-3 px-3">Concepto / Motivo</th>
                    <th scope="col" className="py-3 px-3">Fecha y Hora</th>
                    <th scope="col" className="py-3 px-3">Registrado por</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {movimientosFiltrados.map((m) => {
                    const isIngreso = m.tipo === 'entrada';
                    return (
                      <tr
                        key={m.id}
                        className={`transition-colors ${
                          isIngreso
                            ? 'bg-emerald-50/25 hover:bg-emerald-50/55'
                            : 'bg-rose-50/25 hover:bg-rose-50/55'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isIngreso
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-100 text-rose-800 border border-rose-200'
                          }`}>
                            {isIngreso ? <ArrowDownLeft size={11} strokeWidth={2.4} /> : <ArrowUpRight size={11} strokeWidth={2.4} />}
                            {isIngreso ? 'INGRESO' : 'RETIRO'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 font-black text-sm ${isIngreso ? 'text-emerald-800' : 'text-rose-700'}`}>
                          {isIngreso ? '+' : '-'} Bs {fmt(m.monto)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-neutral-800 max-w-xs truncate">
                          {m.descripcion}
                        </td>
                        <td className="py-2.5 px-3 text-neutral-500 font-medium">
                          {fmtFecha(m.fecha)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-neutral-700">
                          {m.usuario || 'Sistema'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: HISTORIAL DE CAJAS ── */}
      {activeTab === 'historial' && (
        <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
            <div>
              <h3 className="text-sm font-black text-neutral-900">
                {isAdmin ? 'Historial de Turnos de Caja' : 'Cierres de Caja'}
              </h3>
              <p className="text-xs text-neutral-500">
                {isAdmin
                  ? 'Registro de todas las sesiones de caja anteriores y sus arqueos'
                  : 'Turnos de caja cerrados'}
              </p>
            </div>
            {isEncargado && !isAdmin && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-50 border border-amber-200 text-amber-700">
                <Clock size={11} />
                Turnos de Hoy y Propios
              </span>
            )}
          </div>

          {/* ── Barra de Filtros por Rango de Fecha y Estado ── */}
          <form onSubmit={handleFiltrar} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-neutral-50/80 p-3 rounded-xl border border-neutral-200/70 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-neutral-600 mb-1 flex items-center gap-1">
                <Calendar size={12} className="text-neutral-400" /> Fecha Desde:
              </label>
              <input
                type="date"
                value={filtroFechaDesde}
                onChange={(e) => setFiltroFechaDesde(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-[#E31E24]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 mb-1 flex items-center gap-1">
                <Calendar size={12} className="text-neutral-400" /> Fecha Hasta:
              </label>
              <input
                type="date"
                value={filtroFechaHasta}
                onChange={(e) => setFiltroFechaHasta(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-[#E31E24]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 mb-1 flex items-center gap-1">
                <Filter size={12} className="text-neutral-400" /> Estado:
              </label>
              <select
                value={filtroEstadoCaja}
                onChange={(e) => setFiltroEstadoCaja(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-[#E31E24]"
              >
                <option value="">Todos los estados</option>
                <option value="abierta">Abierta</option>
                <option value="cerrada">Cerrada</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                Por Página:
              </label>
              <select
                value={perPageHistorial}
                onChange={(e) => handlePerPageChange(e.target.value)}
                className="w-full bg-white border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-[#E31E24]"
              >
                <option value={10}>10 por página</option>
                <option value={15}>15 por página</option>
                <option value={25}>25 por página</option>
                <option value={50}>50 por página</option>
              </select>
            </div>

            <div className="flex items-end gap-1.5 sm:col-span-2 lg:col-span-1">
              <Button
                type="submit"
                size="sm"
                className="flex-1 bg-[#E31E24] hover:bg-[#C6151B] text-white text-xs font-bold py-1.5 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Search size={13} /> Filtrar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLimpiarFiltros}
                className="px-2.5 py-1.5 text-neutral-600 border-neutral-200 hover:bg-neutral-100 text-xs font-bold cursor-pointer"
                title="Limpiar filtros"
              >
                <RotateCcw size={13} />
              </Button>
            </div>
          </form>

          {loadingHistorial ? (
            <div className="py-12 text-center text-xs text-neutral-500 flex items-center justify-center gap-2">
              <RefreshCw size={16} className="animate-spin text-[#E31E24]" />
              <span>Cargando historial de cajas...</span>
            </div>
          ) : historialCajas.length === 0 ? (
            <div className="text-center py-10 border-2 border-dashed border-neutral-200 rounded-xl">
              <History size={32} className="mx-auto text-neutral-300 mb-2" />
              <p className="text-xs font-bold text-neutral-500">
                No se encontraron turnos de caja con los filtros seleccionados
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse" aria-label="Tabla de historial de cajas">
                  <thead>
                    <tr className="border-b border-neutral-100 text-neutral-400 font-bold uppercase text-[10px] tracking-wider">
                      <th scope="col" className="py-3 px-3">N° Caja</th>
                      <th scope="col" className="py-3 px-3">Estado</th>
                      <th scope="col" className="py-3 px-3">Apertura</th>
                      <th scope="col" className="py-3 px-3">Cierre</th>
                      <th scope="col" className="py-3 px-3">Monto Apertura</th>
                      <th scope="col" className="py-3 px-3">Monto Cierre</th>
                      <th scope="col" className="py-3 px-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {historialCajas.map((c) => (
                      <tr key={c.id || c.id_caja} className="hover:bg-neutral-50/80 transition-colors">
                        <td className="py-3 px-3 font-extrabold text-neutral-900">
                          #{c.id || c.id_caja}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            c.estado === 'abierta'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                          }`}>
                            {c.estado}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-neutral-500 font-medium">
                          {fmtFecha(c.fecha_apertura)}
                        </td>
                        <td className="py-3 px-3 text-neutral-500 font-medium">
                          {fmtFecha(c.fecha_cierre)}
                        </td>
                        <td className="py-3 px-3 font-bold text-neutral-900">
                          Bs {fmt(c.monto_apertura)}
                        </td>
                        <td className="py-3 px-3 font-bold text-neutral-900">
                          {c.monto_cierre !== null ? `Bs ${fmt(c.monto_cierre)}` : '-'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleVerTicketHistorial(c.id || c.id_caja)}
                              className="px-2.5 py-1 bg-neutral-900 hover:bg-black text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                              title="Ver e imprimir ticket de caja"
                            >
                              <FileText size={12} /> Ver Ticket
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ── Controles de Paginación ── */}
              <Pagination
                currentPage={paginaHistorial}
                totalPages={totalPaginasHistorial}
                onPageChange={handlePageChange}
                totalItems={totalCajasHistorial}
                pageSize={perPageHistorial}
              />
            </div>
          )}
        </div>
      )}

      {/* ── Modals Integration ── */}
      {/* MODAL 0: ADVERTENCIA CAJA CERRADA */}
      <Modal
        isOpen={showCajaCerradaModal}
        onClose={() => setShowCajaCerradaModal(false)}
        title="Apertura de Caja Requerida"
        size="sm"
      >
        <div className="space-y-4 p-1 text-center">
          <div className="w-12 h-12 bg-red-50 text-[#E31E24] rounded-2xl flex items-center justify-center mx-auto border border-red-100">
            <AlertTriangle size={24} />
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-neutral-800 text-sm">
              No hay ninguna caja abierta
            </h3>
            <p className="text-xs text-neutral-500 font-medium">
              Debe realizar la apertura de caja antes de registrar ingresos o retiros manuales de efectivo.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCajaCerradaModal(false)}
              className="text-neutral-600 border-neutral-300 text-xs font-bold"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setShowCajaCerradaModal(false);
                setOpenAbrir(true);
              }}
              className="bg-[#E31E24] hover:bg-[#C6151B] text-white text-xs font-bold shadow-sm"
            >
              Ir a Abrir Caja
            </Button>
          </div>
        </div>
      </Modal>

      <AbrirCajaModal
        isOpen={openAbrir}
        onClose={() => setOpenAbrir(false)}
        onSuccess={() => { fetchCajaActiva(); fetchHistorial(); }}
      />

      <MovimientoCajaModal
        isOpen={openMovimiento}
        tipoInicial={tipoMovimientoModal}
        onClose={() => setOpenMovimiento(false)}
        saldoDisponible={saldoEsperado}
        onSuccess={() => { fetchCajaActiva(); }}
      />

      <CierreCajaModal
        isOpen={openCierre}
        onClose={() => setOpenCierre(false)}
        cajaResumen={cajaActiva}
        onSuccess={(cerradaCaja) => {
          fetchCajaActiva();
          fetchHistorial();
          const targetId = cerradaCaja?.id || cerradaCaja?.id_caja || caja?.id_caja;
          if (targetId) handleVerTicketHistorial(targetId);
        }}
      />

      <TicketCierreModal
        isOpen={openTicket}
        onClose={() => setOpenTicket(false)}
        ticketData={selectedTicketData}
      />
    </div>
  );
};

export default CajaPage;
