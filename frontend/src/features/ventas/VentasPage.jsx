import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Card from '../../shared/ui/Card';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import { Plus, Search, Eye, Calendar, Zap, Loader2, AlertCircle, ChevronLeft, ChevronRight, RotateCcw, X, CornerUpLeft, Printer, FileText, Receipt } from 'lucide-react';
import ventasService from '../../services/modules/ventas.service';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../context/NotificationsContext';
import aprobacionesService from '../../services/modules/aprobaciones.service';
import BoletaModal from '../../shared/ui/BoletaModal';
import configuracionService from '../../services/modules/configuracion.service';
import ConfirmDialog from '../../shared/ui/ConfirmDialog';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;

const formatFecha = (isoStr) => {
  if (!isoStr) return '—';
  try {
    return new Date(isoStr).toLocaleString('es-BO', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return isoStr; }
};

const VentasPage = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { pushInstantNotification } = useNotifications();
  // Usa el sistema de permisos real en vez de comparar nombre de rol hardcodeado.
  // Si el backend cambia el nombre del rol, este check seguiría funcionando.
  const puedeRevertir = user?.permissions?.Ventas?.puede_revertir === true;
  const isAdmin = Boolean(user?.is_admin || user?.roles?.some(r => (typeof r === 'string' ? r : r?.nombre)?.toLowerCase() === 'administrador'));

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const ventaIdFromUrl = searchParams.get('ventaId') || searchParams.get('id');

  const [ventas, setVentas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [revertVenta, setRevertVenta] = useState(null);
  const [revertMotivo, setRevertMotivo] = useState('');
  const [procesandoRevert, setProcesandoRevert] = useState(false);

  const [boletaVentaId, setBoletaVentaId] = useState(null);
  const [detalleVenta, setDetalleVenta] = useState(null);
  const [cargandoDetalleVenta, setCargandoDetalleVenta] = useState(false);

  // Filtros de ventas
  const [vendedores, setVendedores] = useState([]);
  const [metodosPago, setMetodosPago] = useState([]);

  const [selectedVendedor, setSelectedVendedor] = useState('');
  const [selectedMetodoPago, setSelectedMetodoPago] = useState('');
  const [selectedEstado, setSelectedEstado] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [buscar, setBuscar] = useState('');
  const [debouncedBuscar, setDebouncedBuscar] = useState('');

  // Estados para Devolución
  const [devolucionVenta, setDevolucionVenta] = useState(null);
  const [devolucionCantidades, setDevolucionCantidades] = useState({});
  const [devolucionMotivo, setDevolucionMotivo] = useState('');
  const [procesandoDevolucion, setProcesandoDevolucion] = useState(false);
  const [cargandoDetallesDevolucion, setCargandoDetallesDevolucion] = useState(false);
  const [showConfirmDevolucion, setShowConfirmDevolucion] = useState(false);

  // Ref para capturar el snapshot de detallesFiltrados en el momento exacto del submit.
  // Evita que el estado devolucionCantidades pueda cambiar entre handleDevolucionSubmit
  // y confirmarRegistroDevolucion (que se ejecuta tras cerrar el ConfirmDialog).
  const devolucionDetallesSnapshotRef = useRef([]);

  useEffect(() => {
    if (ventaIdFromUrl) {
      setBoletaVentaId(ventaIdFromUrl);
    }
    const buscarParam = searchParams.get('buscar') || searchParams.get('boleta');
    if (buscarParam) {
      setBuscar(buscarParam);
    }
  }, [ventaIdFromUrl, searchParams]);

  // Listener global para escanear tickets físicos de venta (ej: V0000000437)
  useBarcodeScanner({
    enabled: !detalleVenta && !devolucionVenta && !boletaVentaId,
    onScan: (scannedCode) => {
      const clean = scannedCode.trim().toUpperCase();
      setBuscar(clean);
      setDebouncedBuscar(clean);
      setPage(1);
    }
  });

  // Cargar catálogos
  useEffect(() => {
    const cargarCatalogos = async () => {
      try {
        if (isAdmin) {
          const resUsers = await configuracionService.usuarios.listar({ per_page: 100 });
          setVendedores(resUsers.data?.data ?? []);
        }

        const resMetodos = await ventasService.metodosPago.listar();
        setMetodosPago(resMetodos.data?.data ?? (Array.isArray(resMetodos.data) ? resMetodos.data : []));
      } catch (err) {
        console.error("Error al cargar catálogos para filtros:", err);
      }
    };
    cargarCatalogos();
  }, [isAdmin]);

  const limpiarFiltros = () => {
    setBuscar('');
    setSelectedVendedor('');
    setSelectedMetodoPago('');
    setSelectedEstado('');
    setFechaDesde('');
    setFechaHasta('');
    setPage(1);
  };

  const handleAbrirDetalleVenta = async (ventaId) => {
    setCargandoDetalleVenta(true);
    try {
      const res = await ventasService.ventas.obtener(ventaId);
      const ventaCompleta = res.data?.data ?? res.data;
      setDetalleVenta(ventaCompleta);
    } catch (err) {
      console.error(err);
      showToast("No se pudieron cargar los detalles de la venta.", "error");
    } finally {
      setCargandoDetalleVenta(false);
    }
  };

  const handleAbrirDevolucion = async (ventaId) => {
    setCargandoDetallesDevolucion(true);
    try {
      const res = await ventasService.ventas.obtener(ventaId);
      const ventaCompleta = res.data?.data ?? res.data;
      setDevolucionVenta(ventaCompleta);
      
      const cantidadesIniciales = {};
      ventaCompleta.detalles?.forEach(d => {
        cantidadesIniciales[d.id] = 0;
      });
      setDevolucionCantidades(cantidadesIniciales);
      setDevolucionMotivo('');
    } catch (err) {
      console.error(err);
      showToast("No se pudieron cargar los detalles de la venta.", "error");
    } finally {
      setCargandoDetallesDevolucion(false);
    }
  };

  const handleDevolucionSubmit = (e) => {
    e.preventDefault();
    if (!devolucionMotivo.trim()) {
      showToast("El motivo de la devolución es obligatorio.", "error");
      return;
    }
    if (devolucionMotivo.trim().length < 5) {
      showToast("El motivo de la devolución debe tener al menos 5 caracteres.", "error");
      return;
    }

    const detallesFiltrados = Object.entries(devolucionCantidades)
      .map(([idDetalle, cant]) => ({
        id_detalle_v: Number(idDetalle),
        cantidad: Number(cant)
      }))
      .filter(item => item.cantidad > 0);

    if (detallesFiltrados.length === 0) {
      showToast("Debe seleccionar al menos 1 producto con cantidad mayor a 0 para devolver.", "error");
      return;
    }

    let excedido = false;
    detallesFiltrados.forEach(item => {
      const originalDetalle = devolucionVenta.detalles.find(d => d.id === item.id_detalle_v);
      if (originalDetalle) {
        const devueltasAnteriores = originalDetalle.cantidad_devuelta ?? 0;
        const disponibles = originalDetalle.cantidad - devueltasAnteriores;
        if (item.cantidad > disponibles) {
          excedido = true;
          showToast(`No se pueden devolver ${item.cantidad} unidades. Solo quedan ${disponibles} disponibles.`, "error");
        }
      }
    });

    if (excedido) return;

    // Capturar snapshot antes de abrir el ConfirmDialog para evitar que
    // un cambio de estado entre ahora y la confirmación altere el payload.
    devolucionDetallesSnapshotRef.current = detallesFiltrados;
    setShowConfirmDevolucion(true);
  };

  const confirmarRegistroDevolucion = async () => {
    setShowConfirmDevolucion(false);
    setProcesandoDevolucion(true);

    // Usar el snapshot capturado en handleDevolucionSubmit, no recalcular desde
    // el estado (que puede haber cambiado si el usuario re-abrió el modal).
    const detallesFiltrados = devolucionDetallesSnapshotRef.current;

    try {
      const payload = {
        motivo: devolucionMotivo.trim(),
        detalles: detallesFiltrados
      };
      const res = await ventasService.ventas.devolucion(devolucionVenta.id, payload);
      if (res.data?.success || res.status === 200 || res.status === 201) {
        const nombreUsuario = user?.nombre_completo || user?.nombre || user?.correo || 'Un usuario';
        const numBoleta = devolucionVenta.numero_boleta || devolucionVenta.id;
        pushInstantNotification({
          type: 'venta_returned',
          category: 'ventas',
          title: `Devolución de Venta (Boleta #${numBoleta})`,
          message: `El usuario ${nombreUsuario} registró la devolución de productos de la Boleta #${numBoleta}. Motivo: "${devolucionMotivo.trim()}".`,
          badgeColor: 'amber',
          link: `/admin/ventas?ventaId=${devolucionVenta.id}`,
          meta: { ventaId: devolucionVenta.id, usuario: nombreUsuario, motivo: devolucionMotivo }
        });
        
        showToast("Devolución registrada con éxito.", "success");
        setDevolucionVenta(null);
        cargarVentas();
      }
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message || err.response?.data?.error || "No se pudo registrar la devolución.";
      showToast(msg, "error");
    } finally {
      setProcesandoDevolucion(false);
    }
  };

  const handleRevertSubmit = async (e) => {
    e.preventDefault();
    // Guard anti-doble-submit: si ya está procesando (ej. presión de Enter en textarea),
    // ignorar la segunda llamada para evitar una doble anulación.
    if (procesandoRevert) return;
    if (!revertMotivo.trim()) {
      showToast("El motivo es obligatorio.", "error");
      return;
    }

    setProcesandoRevert(true);
    try {
      const res = await ventasService.ventas.revertir(revertVenta.id, revertMotivo);
      if (res.data?.success || res.status === 200 || res.status === 201) {
        await aprobacionesService.crear(
          'reversion_venta',
          user.nombre_completo || 'Usuario',
          revertMotivo,
          revertVenta.total,
          0,
          {
            id_venta: revertVenta.id,
            numero_boleta: revertVenta.numero_boleta
          },
          'revertido'
        );

        const nombreUsuario = user?.nombre_completo || user?.nombre || user?.correo || 'Un usuario';
        const numBoleta = revertVenta.numero_boleta || revertVenta.id;
        pushInstantNotification({
          type: 'venta_annulled',
          category: 'ventas',
          title: `Venta Anulada (Boleta #${numBoleta})`,
          message: `El usuario ${nombreUsuario} anuló la Venta Boleta #${numBoleta} (${fmt(revertVenta.total)}). Motivo: "${revertMotivo.trim()}".`,
          badgeColor: 'rose',
          link: `/admin/ventas?ventaId=${revertVenta.id}`,
          meta: { ventaId: revertVenta.id, total: revertVenta.total, usuario: nombreUsuario, motivo: revertMotivo }
        });

        showToast("Venta revertida con éxito.", "success");
        setRevertVenta(null);
        setRevertMotivo('');
        cargarVentas();
      }
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message || err.response?.data?.error || "Error al procesar la reversión.";
      showToast(msg, "error");
    } finally {
      setProcesandoRevert(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBuscar(buscar);
    }, 400);
    return () => clearTimeout(timer);
  }, [buscar]);

  const cargarVentas = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const params = { page, per_page: 15 };
      if (debouncedBuscar.trim()) params.buscar = debouncedBuscar.trim();
      if (selectedVendedor) params.id_usuario = selectedVendedor;
      if (selectedMetodoPago) params.id_metodo_pago = selectedMetodoPago;
      if (selectedEstado) params.estado = selectedEstado;
      if (fechaDesde) params.fecha_desde = fechaDesde;
      if (fechaHasta) params.fecha_hasta = fechaHasta;

      const res = await ventasService.ventas.listar(params);
      const data = res.data;
      setVentas(data?.data ?? []);
      if (data?.meta) {
        setPagination({
          current_page: data.meta.current_page,
          last_page: data.meta.last_page,
          total: data.meta.total,
        });
      }
    } catch {
      setError('No se pudieron cargar las ventas.');
    } finally {
      setCargando(false);
    }
  }, [debouncedBuscar, page, selectedVendedor, selectedMetodoPago, selectedEstado, fechaDesde, fechaHasta]);

  useEffect(() => { cargarVentas(); }, [cargarVentas]);

  // Reset page when search or filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedBuscar, selectedVendedor, selectedMetodoPago, selectedEstado, fechaDesde, fechaHasta]);

  return (
    <div className="space-y-3 font-sans">
      {/* BLOQUE UNIFICADO: Breadcrumbs + Encabezado de la lista + Acción principal */}
      <SectionHeader
        title={isAdmin ? "Historial de Ventas" : "Ventas del Turno Activo"}
        subtitle={isAdmin 
          ? `Monitoreo de transacciones y control de métodos de pago. ${pagination.total > 0 ? `${pagination.total} ventas registradas.` : ''}`
          : `Registro y consulta de ventas de tu turno de caja activo. ${pagination.total > 0 ? `${pagination.total} ventas en este turno.` : ''}`
        }
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Ventas', path: '/admin/ventas' },
          { label: isAdmin ? 'Historial' : 'Turno Activo' }
        ]}
        action={
          <Button
            className="flex items-center gap-1.5 rounded-xl text-xs py-1.5 px-3"
            onClick={() => navigate('/admin/ventas/pos')}
          >
            <Zap size={14} />
            <span>Nueva Venta Rápida — POS</span>
          </Button>
        }
      />

      {/* Main Table Card */}
      <Card>
        {/* Filter bar */}
        <div className="pb-4 border-b border-neutral-100 mb-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* Buscador */}
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
              <input
                type="text"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] focus:bg-white transition-all placeholder-neutral-400"
                placeholder="Buscar por N° Boleta, Código de Barras o Cliente..."
              />
            </div>

            {/* Vendedor (Admin) o Indicador de Turno Activo (Encargado) */}
            {isAdmin ? (
              <select
                value={selectedVendedor}
                onChange={(e) => setSelectedVendedor(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] transition-all text-neutral-600 font-semibold cursor-pointer"
              >
                <option value="">Todos los Vendedores</option>
                {vendedores.map(v => (
                  <option key={v.id_usuario} value={v.id_usuario}>{v.nombre_completo}</option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium truncate" title="Visualizando únicamente las ventas de tu turno">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="truncate font-semibold">Mis Ventas (Turno Activo)</span>
              </div>
            )}

            {/* Método Pago */}
            <select
              value={selectedMetodoPago}
              onChange={(e) => setSelectedMetodoPago(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] transition-all text-neutral-600 font-semibold cursor-pointer"
            >
              <option value="">Todos los Métodos</option>
              {metodosPago.map(mp => {
                const mid = mp.id ?? mp.id_metodo_p;
                return (
                  <option key={mid} value={mid}>{mp.nombre}</option>
                );
              })}
            </select>

            {/* Estado */}
            <select
              value={selectedEstado}
              onChange={(e) => setSelectedEstado(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] transition-all text-neutral-600 font-semibold cursor-pointer"
            >
              <option value="">Todos los Estados</option>
              <option value="completada">Completada</option>
              <option value="anulada">Anulada</option>
              <option value="devuelta">Devuelta</option>
            </select>

            {/* Rango de fechas */}
            <div className="flex gap-1.5 items-center lg:col-span-2">
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                className="w-full px-2 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-[10px] focus:outline-none focus:border-[#E31E24] transition-all text-neutral-600 font-bold"
                title="Fecha Desde"
              />
              <span className="text-[10px] text-neutral-400 font-bold">a</span>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
                className="w-full px-2 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-[10px] focus:outline-none focus:border-[#E31E24] transition-all text-neutral-600 font-bold"
                title="Fecha Hasta"
              />
              {(buscar || selectedVendedor || selectedMetodoPago || selectedEstado || fechaDesde || fechaHasta) && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="p-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-500 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                  title="Limpiar Filtros"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-xl p-3 mb-4 text-xs text-rose-700">
            <AlertCircle size={14} className="shrink-0" />
            {error}
            <button type="button" onClick={cargarVentas} className="ml-auto underline font-semibold cursor-pointer">
              Reintentar
            </button>
          </div>
        )}

        {/* Loading */}
        {cargando ? (
          <div className="flex items-center justify-center py-16 text-neutral-400">
            <Loader2 size={24} className="animate-spin mr-2" />
            <span className="text-xs font-semibold">Cargando ventas...</span>
          </div>
        ) : (
          <>
            {/* Transactions Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-4">Boleta</th>
                    <th className="py-3.5 px-4">Fecha y Hora</th>
                    <th className="py-3.5 px-4">Vendedor</th>
                    <th className="py-3.5 px-4">Método Pago</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-center">Estado</th>
                    <th className="py-3.5 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ventas.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-400 text-xs font-semibold">
                        No se encontraron ventas.
                      </td>
                    </tr>
                  ) : (
                    ventas.map((s) => {
                      const esAnulada = s.estado === 'anulada';
                      return (
                      <tr key={s.id} className={`border-b border-neutral-100 transition-all font-medium ${
                        esAnulada ? 'bg-rose-50/20 text-neutral-400 hover:bg-rose-50/30' : 'hover:bg-neutral-50/50'
                      }`}>
                        <td className="py-3.5 px-4 font-mono font-black">
                          <span className={esAnulada ? 'line-through text-neutral-400' : 'text-neutral-700'}>
                            #{String(s.numero_boleta ?? s.id).padStart(6, '0')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-neutral-600">
                          <div className={`flex items-center gap-1.5 ${esAnulada ? 'line-through text-neutral-400' : ''}`}>
                            <Calendar size={11} className="text-neutral-400 shrink-0" />
                            {formatFecha(s.fecha_hora)}
                          </div>
                        </td>
                        <td className={`py-3.5 px-4 font-semibold ${esAnulada ? 'text-neutral-400 line-through' : 'text-neutral-700'}`}>
                          <div>{s.usuario?.nombre ?? '—'}</div>
                          {s.cliente_nombre && (
                            <div className="text-[10px] font-bold text-neutral-500 mt-0.5">
                              Cliente: {s.cliente_nombre}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant="neutral" className="font-bold">
                            {s.metodo_pago?.nombre ?? '—'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex flex-col items-end">
                            <span className={`font-black ${esAnulada ? 'line-through text-neutral-400' : 'text-neutral-800'}`}>
                              {fmt(s.total_neto ?? s.total)}
                            </span>
                            {Number(s.total_devuelto || 0) > 0 && (
                              <span
                                className="text-[10px] text-amber-600 font-bold"
                                title={`Total inicial: ${fmt(s.total)} | Devuelto: -${fmt(s.total_devuelto)}`}
                              >
                                Dev. -{fmt(s.total_devuelto)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <Badge
                            variant={
                              s.estado === 'anulada'
                                ? 'danger'
                                : s.estado === 'devuelta' || Number(s.total_devuelto || 0) >= Number(s.total)
                                ? 'warning'
                                : Number(s.total_devuelto || 0) > 0
                                ? 'warning'
                                : 'success'
                            }
                            className="text-[8px] py-0 px-1.5 font-bold uppercase"
                          >
                            {s.estado === 'anulada'
                              ? 'Anulada'
                              : s.estado === 'devuelta' || Number(s.total_devuelto || 0) >= Number(s.total)
                              ? 'Devuelta'
                              : Number(s.total_devuelto || 0) > 0
                              ? 'Parcial Dev.'
                              : 'Completada'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5 mx-auto">
                            <button
                              type="button"
                              onClick={() => handleAbrirDetalleVenta(s.id)}
                              className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-all cursor-pointer"
                              title="Ver Detalle de Venta"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setBoletaVentaId(s.id)}
                              className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-all cursor-pointer"
                              title="Imprimir Boleta / Ticket"
                            >
                              <Printer size={13} />
                            </button>
                            {s.estado === 'completada' && (
                              <>
                                {puedeRevertir && (
                                  <button
                                    type="button"
                                    onClick={() => handleAbrirDevolucion(s.id)}
                                    className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all cursor-pointer"
                                    title="Devolución / Reembolso"
                                  >
                                    <CornerUpLeft size={13} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setRevertVenta(s)}
                                  className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                                  title={puedeRevertir ? "Revertir Venta" : "Solicitar Reversión"}
                                >
                                  <RotateCcw size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {pagination.total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-neutral-100 text-xs">
                <span className="text-[11px] font-semibold text-neutral-500">
                  Mostrando <span className="font-bold text-neutral-800">{ventas.length}</span> de <span className="font-bold text-neutral-800">{pagination.total}</span> ventas registradas
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Number(page) <= 1 || cargando}
                    onClick={() => setPage((p) => Math.max(1, Number(p) - 1))}
                    className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:bg-neutral-50 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-all cursor-pointer"
                    title="Página anterior"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="text-[11px] font-bold text-neutral-700 px-1">
                    Página {Number(pagination.current_page || page)} de {Math.max(1, Number(pagination.last_page || 1))}
                  </span>
                  <button
                    type="button"
                    disabled={Number(page) >= Math.max(1, Number(pagination.last_page || 1)) || cargando}
                    onClick={() => setPage((p) => Number(p) + 1)}
                    className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:bg-neutral-50 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-all cursor-pointer"
                    title="Página siguiente"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      {/* ─── MODAL: REVERT VENTA / SOLICITAR REVERSION ───────────────────────── */}
      {revertVenta && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full border border-neutral-100 shadow-xl space-y-4 font-sans select-none">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wide">
                Revertir Venta
              </h3>
              <button 
                onClick={() => { setRevertVenta(null); setRevertMotivo(''); }}
                className="p-1 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="text-xs text-neutral-600 space-y-2">
              <p>
                Está a punto de revertir la venta{' '}
                <strong className="text-neutral-800 font-bold">#{String(revertVenta.numero_boleta ?? revertVenta.id).padStart(6, '0')}</strong>{' '}
                por un monto total de <strong className="text-primary font-black">Bs {Number(revertVenta.total).toFixed(2)}</strong>.
              </p>
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-bold space-y-1">
                <p>⚠️ Esta acción es irreversible y no se puede deshacer una vez anulada.</p>
                <p>Se procesará directamente y quedará registrada en el historial de auditoría de la Boutique.</p>
              </div>
            </div>

            <form onSubmit={handleRevertSubmit} className="space-y-4 text-xs font-semibold text-neutral-700">
              <div className="flex flex-col space-y-1">
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Motivo / Justificación de la Reversión</label>
                <textarea
                  value={revertMotivo}
                  onChange={(e) => setRevertMotivo(e.target.value)}
                  placeholder="Ej: Cliente solicitó cambio de prenda o devolución de dinero."
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-primary text-xs font-semibold text-neutral-800 h-20 resize-none"
                  required
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-neutral-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => { setRevertVenta(null); setRevertMotivo(''); }}
                  className="py-2 px-4 rounded-xl cursor-pointer bg-white"
                >
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  disabled={procesandoRevert}
                  className="bg-[#E31E24] hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold animate-pulse-slow"
                >
                  {procesandoRevert ? 'Procesando...' : 'Confirmar Reversión'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: DETALLE COMPLETO DE VENTA ──────────────────────────────── */}
      {detalleVenta && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-2xl w-full border border-neutral-100 shadow-xl space-y-4 font-sans select-none max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-700">
                  <Receipt size={16} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wide">
                      Detalle de Venta
                    </h3>
                    <Badge
                      variant={
                        detalleVenta.estado === 'anulada'
                          ? 'danger'
                          : detalleVenta.estado === 'devuelta' || Number(detalleVenta.total_devuelto || 0) >= Number(detalleVenta.total)
                          ? 'warning'
                          : Number(detalleVenta.total_devuelto || 0) > 0
                          ? 'warning'
                          : 'success'
                      }
                      className="text-[9px] font-bold uppercase"
                    >
                      {detalleVenta.estado === 'anulada'
                        ? 'ANULADA'
                        : detalleVenta.estado === 'devuelta' || Number(detalleVenta.total_devuelto || 0) >= Number(detalleVenta.total)
                        ? 'DEVUELTA'
                        : Number(detalleVenta.total_devuelto || 0) > 0
                        ? 'PARCIAL DEVUELTA'
                        : 'COMPLETADA'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 font-semibold mt-0.5">
                    <span>Boleta #{String(detalleVenta.numero_boleta ?? detalleVenta.id).padStart(6, '0')}</span>
                    <span>·</span>
                    <span className="text-[10px] text-neutral-500 font-bold">
                      {detalleVenta.cliente_nombre ? `Cliente: ${detalleVenta.cliente_nombre}` : 'Venta sin registro de cliente (Mostrador)'}
                    </span>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setDetalleVenta(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-600 cursor-pointer transition-all"
              >
                <X size={16} />
              </button>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-neutral-50 rounded-xl border border-neutral-100 text-xs">
              <div>
                <span className="text-[10px] text-neutral-400 font-bold block uppercase tracking-wider">Fecha y Hora</span>
                <span className="font-bold text-neutral-700">{formatFecha(detalleVenta.fecha_hora)}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 font-bold block uppercase tracking-wider">Vendedor</span>
                <span className="font-bold text-neutral-700">{detalleVenta.usuario?.nombre ?? '—'}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 font-bold block uppercase tracking-wider">Método de Pago</span>
                <span className="font-bold text-neutral-700">{detalleVenta.metodo_pago?.nombre ?? '—'}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 font-bold block uppercase tracking-wider">Caja</span>
                <span className="font-bold text-neutral-700">{detalleVenta.caja?.id ? `Caja #${detalleVenta.caja.id}` : '—'}</span>
              </div>
            </div>

            {/* Table of items */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Prendas / Artículos Vendidos</label>
              <div className="border border-neutral-200/60 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200/60 text-neutral-500 font-bold">
                      <th className="py-2.5 px-3">Producto / Variante</th>
                      <th className="py-2.5 px-3 text-center">Cant.</th>
                      <th className="py-2.5 px-3 text-right">Precio Unit.</th>
                      <th className="py-2.5 px-3 text-center">Devuelto</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalleVenta.detalles?.map((d) => {
                      const prodName = d.variante?.producto?.nombre ?? d.pieza?.producto?.nombre ?? 'Producto';
                      const getTalla = (obj) => typeof obj?.talla === 'object' ? (obj.talla?.valor || obj.talla?.nombre) : obj?.talla;
                      const getColor = (obj) => typeof obj?.color === 'object' ? (obj.color?.nombre || obj.color?.valor) : obj?.color;
                      const specText = d.variante 
                        ? `Talla: ${getTalla(d.variante) || 'Única'} · Color: ${getColor(d.variante) || 'Varios'} · Cód: ${d.variante.codigo_barra}`
                        : d.pieza
                          ? `Pieza única · Cód: ${d.pieza.codigo_barra || ''}${getTalla(d.pieza) ? ` (${getTalla(d.pieza)} / ${getColor(d.pieza) || 'Varios'})` : ''}`
                          : '';
                      const montoDevueltoLinea = Number(d.monto_devuelto ?? 0);
                      return (
                        <tr key={d.id} className="border-b border-neutral-100 hover:bg-neutral-50/40 text-neutral-600 font-medium">
                          <td className="py-2.5 px-3">
                            <div className="flex flex-col">
                              <span className="font-bold text-neutral-800">{prodName}</span>
                              <span className="text-[10px] text-neutral-400 font-semibold">{specText}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-neutral-700">
                            {d.cantidad}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-neutral-700">
                            {fmt(d.precio_unitario)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {d.cantidad_devuelta > 0 ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/60 text-[10px] font-bold">
                                {d.cantidad_devuelta} ({fmt(montoDevueltoLinea)})
                              </span>
                            ) : (
                              <span className="text-neutral-300 text-[11px]">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-neutral-800">
                            {fmt(d.subtotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Financial Summary */}
            {(() => {
              const totalDevuelto = Number(
                detalleVenta.total_devuelto ??
                detalleVenta.detalles?.reduce((acc, d) => acc + (Number(d.monto_devuelto) || 0), 0) ??
                0
              );
              const totalNeto = Math.max(0, Number(detalleVenta.total) - totalDevuelto);

              return (
                <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/70 space-y-2 text-xs">
                  <div className="flex justify-between text-neutral-500 font-semibold">
                    <span>Subtotal Original</span>
                    <span>{fmt(detalleVenta.subtotal)}</span>
                  </div>
                  {Number(detalleVenta.descuento || 0) > 0 && (
                    <div className="flex justify-between text-rose-600 font-semibold">
                      <span>Descuento Aplicado en Venta</span>
                      <span>- {fmt(detalleVenta.descuento)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-neutral-600 font-semibold">
                    <span>Total Inicial de Venta</span>
                    <span className={totalDevuelto > 0 ? "line-through text-neutral-400 font-medium" : "font-bold"}>
                      {fmt(detalleVenta.total)}
                    </span>
                  </div>

                  {totalDevuelto > 0 && (
                    <div className="flex justify-between items-center text-amber-800 font-bold bg-amber-50/90 px-2.5 py-1.5 rounded-lg border border-amber-200">
                      <div className="flex flex-col">
                        <span>Total Reembolsado / Devuelto</span>
                        <span className="text-[10px] text-amber-700/80 font-medium">Reembolsado al cliente en caja de turno</span>
                      </div>
                      <span className="text-sm font-extrabold">- {fmt(totalDevuelto)}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200">
                    <div className="flex flex-col">
                      <span className="text-xs font-black uppercase text-neutral-700 tracking-wider">
                        {totalDevuelto > 0 ? "Total Neto Actual (En Caja)" : "Total de Venta"}
                      </span>
                      {totalDevuelto > 0 && (
                        <span className="text-[10px] text-neutral-400 font-medium">
                          (Total inicial pagado menos devoluciones)
                        </span>
                      )}
                    </div>
                    <span className="text-lg font-black text-[#E31E24] tracking-tight">
                      {fmt(totalNeto)}
                    </span>
                  </div>

                  {detalleVenta.monto_recibido !== null && (
                    <div className="flex justify-between text-neutral-500 text-[11px] pt-1.5 border-t border-neutral-100">
                      <span>Efectivo Recibido Original: {fmt(detalleVenta.monto_recibido)}</span>
                      <span>Cambio Entregado Original: {fmt(detalleVenta.cambio)}</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setBoletaVentaId(detalleVenta.id);
                }}
                className="py-2 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Printer size={14} />
                <span>Imprimir Boleta / Ticket</span>
              </Button>
              <Button
                type="button"
                onClick={() => setDetalleVenta(null)}
                className="bg-neutral-800 hover:bg-neutral-900 text-white py-2 px-4 rounded-xl cursor-pointer font-bold text-xs"
              >
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      )}

      {boletaVentaId && (
        <BoletaModal
          isOpen={!!boletaVentaId}
          ventaId={boletaVentaId}
          tipo="venta"
          onClose={() => setBoletaVentaId(null)}
          title="Boleta de Venta"
        />
      )}

      {/* ─── MODAL: DEVOLUCION / REEMBOLSO DE PRODUCTOS ───────────────────────── */}
      {devolucionVenta && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-2xl w-full border border-neutral-100 shadow-xl space-y-4 font-sans select-none max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wide">
                  Registrar Devolución / Reembolso
                </h3>
                <span className="text-[10px] text-neutral-400 font-semibold mt-0.5">
                  Boleta #{String(devolucionVenta.numero_boleta ?? devolucionVenta.id).padStart(6, '0')} — Total: {fmt(devolucionVenta.total)}
                </span>
              </div>
              <button 
                onClick={() => setDevolucionVenta(null)}
                className="p-1 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleDevolucionSubmit} className="space-y-4 text-xs font-semibold text-neutral-700">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Productos en la Venta</label>
                <div className="border border-neutral-200/60 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200/60 text-neutral-500 font-bold">
                        <th className="py-2.5 px-3">Producto / Variante</th>
                        <th className="py-2.5 px-3 text-right">Precio Venta</th>
                        <th className="py-2.5 px-3 text-center">Comprado</th>
                        <th className="py-2.5 px-3 text-center">Ya Devuelto</th>
                        <th className="py-2.5 px-3 text-center">Disponible</th>
                        <th className="py-2.5 px-3 text-center w-24">A Devolver</th>
                        <th className="py-2.5 px-3 text-right">Reembolso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {devolucionVenta.detalles?.map(d => {
                        const devueltasAnteriores = d.cantidad_devuelta ?? 0;
                        const disponibles = d.cantidad - devueltasAnteriores;
                        const prodName = d.variante?.producto?.nombre ?? d.pieza?.producto?.nombre ?? 'Producto';
                        const getTalla = (obj) => typeof obj?.talla === 'object' ? (obj.talla?.valor || obj.talla?.nombre) : obj?.talla;
                        const getColor = (obj) => typeof obj?.color === 'object' ? (obj.color?.nombre || obj.color?.valor) : obj?.color;
                        const specText = d.variante 
                          ? `Talla: ${getTalla(d.variante) || 'Única'} - Color: ${getColor(d.variante) || 'Varios'}`
                          : d.pieza
                            ? `P. única: ${d.pieza.codigo_barra || ''}${getTalla(d.pieza) ? ` (${getTalla(d.pieza)} / ${getColor(d.pieza) || 'Varios'})` : ''}`
                            : '';
                        return (
                          <tr key={d.id} className="border-b border-neutral-100 hover:bg-neutral-50/40 text-neutral-600 font-medium">
                            <td className="py-2 px-3">
                              <div className="flex flex-col">
                                <span className="font-bold text-neutral-800">{prodName}</span>
                                <span className="text-[10px] text-neutral-400 font-semibold">{specText}</span>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-neutral-700">
                              {fmt(d.precio_unitario)}
                            </td>
                            <td className="py-2 px-3 text-center font-bold">{d.cantidad}</td>
                            <td className="py-2 px-3 text-center text-neutral-400 font-bold">{devueltasAnteriores}</td>
                            <td className="py-2 px-3 text-center text-emerald-600 font-bold">{disponibles}</td>
                            <td className="py-2 px-3 text-center">
                              {disponibles > 1 ? (
                                <input
                                  type="number"
                                  min="0"
                                  max={disponibles}
                                  value={devolucionCantidades[d.id] ?? 0}
                                  onChange={(e) => {
                                    const val = Math.min(disponibles, Math.max(0, parseInt(e.target.value) || 0));
                                    setDevolucionCantidades(prev => ({
                                      ...prev,
                                      [d.id]: val
                                    }));
                                  }}
                                  disabled={disponibles === 0}
                                  className="w-16 px-2 py-1 text-center font-bold text-xs bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-[#E31E24] disabled:opacity-30"
                                />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={(devolucionCantidades[d.id] ?? 0) === disponibles && disponibles > 0}
                                  onChange={(e) => {
                                    const isChecked = e.target.checked;
                                    setDevolucionCantidades(prev => ({
                                      ...prev,
                                      [d.id]: isChecked ? disponibles : 0
                                    }));
                                  }}
                                  disabled={disponibles === 0}
                                  className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed accent-red-600 scale-110"
                                />
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-black text-neutral-800">
                              {fmt(d.precio_unitario * (devolucionCantidades[d.id] ?? 0))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Resumen de Reembolso */}
              <div className="flex items-center justify-between p-3.5 bg-neutral-50 border border-neutral-200/60 rounded-xl">
                <div className="flex flex-col">
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Total a Reembolsar al Cliente</span>
                  <span className="text-[9px] text-neutral-500 font-semibold mt-0.5">Calculado automáticamente en base a la cantidad devuelta y el precio de venta original</span>
                </div>
                <span className="text-base text-primary font-black">
                  {fmt(devolucionVenta.detalles?.reduce((acc, d) => {
                    const cant = devolucionCantidades[d.id] ?? 0;
                    return acc + (d.precio_unitario * cant);
                  }, 0))}
                </span>
              </div>

              <div className="flex flex-col space-y-1">
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Motivo de la Devolución / Reembolso</label>
                <textarea
                  value={devolucionMotivo}
                  onChange={(e) => setDevolucionMotivo(e.target.value)}
                  placeholder="Justifique el motivo de la devolución (ej: Prenda con falla de fábrica, cambio de talla, etc.)"
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-primary text-xs font-semibold text-neutral-800 h-16 resize-none"
                  required
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-neutral-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setDevolucionVenta(null)}
                  className="py-2 px-4 rounded-xl cursor-pointer bg-white"
                >
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  disabled={procesandoDevolucion}
                  className="bg-[#E31E24] hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold transition-all"
                >
                  {procesandoDevolucion ? 'Procesando...' : 'Confirmar Devolución'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── LOADING OVERLAY FOR DETAILS ─────────────────────────────────────── */}
      {(cargandoDetallesDevolucion || cargandoDetalleVenta) && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-[1px] flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-4 border border-neutral-100 shadow-xl flex items-center gap-3">
            <Loader2 className="animate-spin text-primary" size={20} />
            <span className="text-xs font-bold text-neutral-700">Cargando detalles de la venta...</span>
          </div>
        </div>
      )}
      {showConfirmDevolucion && (
        <ConfirmDialog
          isOpen={showConfirmDevolucion}
          onClose={() => setShowConfirmDevolucion(false)}
          onConfirm={confirmarRegistroDevolucion}
          title="¿Está seguro de procesar esta devolución?"
          message="Esta acción no se puede revertir ni deshacer una vez confirmada la operación. Se reintegrarán los artículos al inventario y se descontará el monto financiero correspondiente de la caja activa."
          confirmText="Confirmar Devolución"
          cancelText="Cancelar"
          variant="danger"
          loading={procesandoDevolucion}
        />
      )}
      </Card>
    </div>
  );
};

export default VentasPage;
