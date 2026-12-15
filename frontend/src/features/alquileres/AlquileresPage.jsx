import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Button from '../../shared/ui/Button';
import Modal from '../../shared/ui/Modal';
import DressPlaceholder from '../../shared/components/ui/DressPlaceholder';
import BoletaModal from '../../shared/ui/BoletaModal';
import alquileresService from '../../services/modules/alquileres.service';
import ventasService from '../../services/modules/ventas.service';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import NuevoAlquilerModal from './NuevoAlquilerModal';
import DevolucionAlquilerModal from './DevolucionAlquilerModal';
import DetalleAlquilerModal from './DetalleAlquilerModal';
import useBarcodeScanner from '../../hooks/useBarcodeScanner';
import { 
  Plus, 
  Calendar, 
  User, 
  Phone, 
  ShieldCheck, 
  CheckCircle2, 
  Eye, 
  Check, 
  Printer, 
  ChevronLeft, 
  ChevronRight, 
  AlertTriangle, 
  Barcode, 
  List, 
  LayoutGrid,
  X
} from 'lucide-react';

const ContractCardImage = ({ src, alt }) => {
  const [imgError, setImgError] = useState(!src);

  useEffect(() => {
    setImgError(!src);
  }, [src]);

  if (imgError || !src) {
    return <DressPlaceholder className="w-full h-full" />;
  }

  return (
    <img 
      src={src} 
      alt={alt} 
      className="w-full h-full object-contain z-10"
      onError={() => setImgError(true)}
    />
  );
};

const AlquileresSearchInput = React.memo(({ value: externalValue, onSearchChange }) => {
  const [localVal, setLocalVal] = useState(externalValue || '');
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const lastEmittedRef = useRef(externalValue || '');

  // Sincronizar cambios externos (ej. escáner global o URL)
  useEffect(() => {
    const isFocused = inputRef.current && document.activeElement === inputRef.current;
    if (externalValue === '' || !isFocused || externalValue !== lastEmittedRef.current) {
      setLocalVal(externalValue || '');
      lastEmittedRef.current = externalValue || '';
    }
  }, [externalValue]);

  const handleChange = (e) => {
    const nextVal = e.target.value;
    setLocalVal(nextVal);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    timerRef.current = setTimeout(() => {
      lastEmittedRef.current = nextVal;
      onSearchChange(nextVal);
    }, 200);
  };

  const handleClear = () => {
    setLocalVal('');
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastEmittedRef.current = '';
    onSearchChange('');
    if (inputRef.current) inputRef.current.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (timerRef.current) clearTimeout(timerRef.current);
      lastEmittedRef.current = localVal;
      onSearchChange(localVal);
    }
  };

  return (
    <div className="relative flex-1 flex items-center border border-[#E31E24]/60 hover:border-[#E31E24] focus-within:border-[#E31E24] focus-within:ring-1 focus-within:ring-[#E31E24]/30 rounded-xl pl-3 pr-2 py-1.5 bg-white transition-all">
      <Barcode size={15} className="text-[#E31E24] mr-2 shrink-0 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        placeholder="Buscar por nombre de prenda, código de barras o cliente..."
        value={localVal}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="w-full text-xs font-semibold outline-none bg-transparent text-neutral-700 placeholder-neutral-400 pr-1"
      />
      {localVal && (
        <button
          type="button"
          onClick={handleClear}
          className="text-neutral-400 hover:text-neutral-600 p-1 rounded-md hover:bg-neutral-100 cursor-pointer shrink-0"
          title="Limpiar búsqueda"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
});

const AlquileresPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const alqIdFromUrl = searchParams.get('id_alquiler') || searchParams.get('id') || searchParams.get('alquilerId');
  const buscarFromUrl = searchParams.get('buscar') || searchParams.get('q');
  const tabFromUrl = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(() => (tabFromUrl && ['activos', 'historial', 'todos'].includes(tabFromUrl)) ? tabFromUrl : 'activos');
  const [alquileres, setAlquileres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  // Pagination & Filters state
  const [page, setPage] = useState(1);
  const perPage = 12;
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [debouncedSearch, setDebouncedSearch] = useState(() => buscarFromUrl || '');
  const [estadoFiltro, setEstadoFiltro] = useState('');

  // Modals state
  const [isNuevoModalOpen, setIsNuevoModalOpen] = useState(false);
  const [verifyingCaja, setVerifyingCaja] = useState(false);
  const [showCajaCerradaModal, setShowCajaCerradaModal] = useState(false);

  const [selectedAlquilerDevolucion, setSelectedAlquilerDevolucion] = useState(null);
  const [selectedAlquilerDetalleId, setSelectedAlquilerDetalleId] = useState(() => alqIdFromUrl || null);
  const [boletaUrl, setBoletaUrl] = useState(null);

  // Manejo de parámetros provenientes de notificaciones
  useEffect(() => {
    if (alqIdFromUrl) {
      setSelectedAlquilerDetalleId(alqIdFromUrl);
    }
  }, [alqIdFromUrl]);

  useEffect(() => {
    if (buscarFromUrl && buscarFromUrl !== searchTerm) {
      setSearchTerm(buscarFromUrl);
    }
  }, [buscarFromUrl]);

  useEffect(() => {
    if (tabFromUrl && ['activos', 'historial', 'todos'].includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  // Listener global para escanear boletas físicas de alquiler (ej: A0000000005)
  useBarcodeScanner({
    enabled: !isNuevoModalOpen && !selectedAlquilerDevolucion && !selectedAlquilerDetalleId && !boletaUrl,
    onScan: (scannedCode) => {
      const clean = scannedCode.trim().toUpperCase();
      setSearchTerm(clean);
      setDebouncedSearch(clean);
      setPage(1);
    }
  });

  const searchControllerRef = useRef(null);
  const requestIdRef = useRef(0);

  // Fetch rentals list from backend with AbortController + requestId guards
  const fetchAlquileres = useCallback(async () => {
    if (searchControllerRef.current) {
      searchControllerRef.current.abort();
    }
    const controller = new AbortController();
    searchControllerRef.current = controller;
    const currentRequestId = ++requestIdRef.current;

    setLoading(true);
    setError(null);

    const params = {
      page,
      per_page: perPage,
      buscar: debouncedSearch.trim() || undefined,
      estado: estadoFiltro || (debouncedSearch.trim() ? undefined : (activeTab === 'activos' ? 'activo' : activeTab === 'historial' ? 'devuelto' : undefined)),
    };

    try {
      const res = await alquileresService.listar(params, { signal: controller.signal });
      if (currentRequestId !== requestIdRef.current) return;

      const data = res.data?.data || res.data || [];
      const meta = res.data?.meta || {};

      setAlquileres(data);
      setTotalPages(meta.last_page || 1);
      setTotalCount(meta.total || data.length);
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || currentRequestId !== requestIdRef.current) {
        return;
      }
      console.error("Error cargando alquileres:", err);
      setError("No se pudieron cargar los registros de alquileres.");
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [page, perPage, debouncedSearch, estadoFiltro, activeTab]);

  useEffect(() => {
    fetchAlquileres();
    return () => {
      if (searchControllerRef.current) {
        searchControllerRef.current.abort();
      }
    };
  }, [fetchAlquileres]);

  // Handle printing boleta / ticket
  const handleImprimirBoleta = (alquilerId, e) => {
    if (e) e.stopPropagation();
    setBoletaUrl(alquileresService.obtenerBoletaUrl(alquilerId));
  };

  // Validación previa de caja antes de abrir el formulario de nuevo alquiler
  const handleOpenNuevoAlquiler = async () => {
    setVerifyingCaja(true);
    try {
      const res = await ventasService.caja.obtenerEstado();
      const data = res.data?.data || res.data;
      if (data && data.activa) {
        setIsNuevoModalOpen(true);
      } else {
        setShowCajaCerradaModal(true);
      }
    } catch {
      // 404 u otro error: no hay caja abierta
      setShowCajaCerradaModal(true);
    } finally {
      setVerifyingCaja(false);
    }
  };

  return (
    <div className="space-y-3 font-sans select-none">
      
      {/* BLOQUE UNIFICADO: Breadcrumbs + Encabezado de Sección + Acción de la Lista */}
      <SectionHeader
        title="Gestión de Alquileres"
        subtitle="Gestión de arriendos, prendas prestadas, garantías e historial auditado."
        icon={Calendar}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Alquileres', path: '/admin/alquileres' },
          { label: 'Gestión de Arriendos' }
        ]}
        action={
          <Button 
            onClick={handleOpenNuevoAlquiler}
            disabled={verifyingCaja}
            className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-1.5 px-3 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Plus size={14} />
            <span>{verifyingCaja ? 'Verificando Caja...' : 'Registrar Nuevo Alquiler'}</span>
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-white p-3 rounded-xl border border-neutral-200/80 shadow-2xs">
        
        {/* Tabs */}
        <div className="flex bg-neutral-100 p-1 rounded-xl text-xs font-bold space-x-1">
          <button
            onClick={() => { setActiveTab('activos'); setEstadoFiltro(''); setPage(1); }}
            className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'activos'
                ? 'bg-white text-primary font-bold shadow-sm'
                : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            Alquileres Activos
          </button>
          <button
            onClick={() => { setActiveTab('historial'); setEstadoFiltro(''); setPage(1); }}
            className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'historial'
                ? 'bg-white text-primary font-bold shadow-sm'
                : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            Devueltos / Historial
          </button>
          <button
            onClick={() => { setActiveTab('todos'); setEstadoFiltro(''); setPage(1); }}
            className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'todos'
                ? 'bg-white text-primary font-bold shadow-sm'
                : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            Todos ({totalCount})
          </button>
        </div>

        {/* Search input, State select & Toggle Layout */}
        <div className="flex flex-1 max-w-xl gap-2 items-center">
          
          {/* Decoupled search input with local state & 200ms debounce */}
          <AlquileresSearchInput
            value={debouncedSearch}
            onSearchChange={(term) => {
              setDebouncedSearch(term);
              setPage(1);
            }}
          />

          {/* State select */}
          <select
            value={estadoFiltro}
            onChange={(e) => { setEstadoFiltro(e.target.value); setPage(1); }}
            className="border border-neutral-200 rounded-xl px-3 py-1.5 text-xs font-bold text-neutral-700 bg-white hover:border-neutral-300 focus:ring-1 focus:ring-[#E31E24]/30 focus:border-[#E31E24] outline-none transition-all cursor-pointer"
          >
            <option value="">Todos los Estados</option>
            <option value="activo">Activo</option>
            <option value="atrasado">Atrasado</option>
            <option value="devuelto">Devuelto</option>
          </select>

          {/* View mode toggle (List vs Grid) */}
          <div className="flex bg-neutral-100 p-0.5 rounded-xl border border-neutral-200 shrink-0">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-neutral-800 shadow-xs'
                  : 'text-neutral-400 hover:text-neutral-600'
              }`}
              title="Vista de Lista"
            >
              <List size={14} />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-neutral-800 shadow-xs'
                  : 'text-neutral-400 hover:text-neutral-600'
              }`}
              title="Vista de Cuadrícula"
            >
              <LayoutGrid size={14} />
            </button>
          </div>

        </div>
      </div>

      {/* Main Grid Content (Grilla compacta de 4 columnas en Desktop) */}
      {loading ? (
        <div className="p-12 text-center bg-white border border-neutral-200 rounded-2xl">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-neutral-500">Cargando contratos de alquiler...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center bg-red-50 border border-red-200 rounded-2xl text-red-600 font-bold text-xs space-y-2">
          <AlertTriangle size={24} className="mx-auto text-red-500" />
          <p>{error}</p>
          <Button variant="outline" size="sm" onClick={fetchAlquileres}>Reintentar</Button>
        </div>
      ) : alquileres.length === 0 ? (
        <div className="p-12 text-center bg-white border border-neutral-200/80 rounded-2xl shadow-sm space-y-3">
          <Calendar size={28} className="text-neutral-400 mx-auto" />
          <p className="text-sm font-bold text-neutral-700">No se encontraron alquileres</p>
          <p className="text-xs text-neutral-400 max-w-sm mx-auto">
            No existen registros que coincidan con el filtro seleccionado. Haga clic en "Registrar Nuevo Alquiler" para crear uno.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {viewMode === 'list' ? (
        <div className="bg-white border border-neutral-200/80 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-100 text-neutral-500 font-bold uppercase text-[9px] tracking-wider">
                  <th className="py-3 px-4">Contrato</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Prenda(s)</th>
                  <th className="py-3 px-4">Devolución</th>
                  <th className="py-3 px-4">Garantía</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-semibold text-neutral-600">
                {alquileres.map((item) => {
                  const id_alq = item.id_alquiler;
                  const formattedId = item.id || `#ALQ-${id_alq}`;
                  const clienteNombre = item.cliente?.nombre || 'Cliente General';
                  const clienteTel = item.cliente?.telefono || 'Sin teléfono';
                  const fechaEstimadaObj = new Date(item.fecha_devolucion_estimada);
                  const estaAtrasado = item.estado === 'atrasado' || 
                    (item.estado === 'activo' && fechaEstimadaObj < new Date());
                  const isDevuelto = item.estado === 'devuelto';
                  
                  const detalles = item.detalles || [];
                  const prendasText = detalles.map(d => d.pieza?.producto?.nombre || d.pieza?.producto?.nombre_p || (d.pieza?.codigo_barra ? `Prenda (${d.pieza.codigo_barra})` : 'Prenda')).join(', ') || 'Sin prendas';

                  return (
                    <tr key={id_alq} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-neutral-800">
                        {formattedId}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-neutral-800">{clienteNombre}</p>
                        <p className="text-[10px] text-neutral-400">{clienteTel}</p>
                      </td>
                      <td className="py-3 px-4 max-w-xs truncate" title={prendasText}>
                        {prendasText}
                      </td>
                      <td className="py-3 px-4">
                        <p className={estaAtrasado && !isDevuelto ? 'text-red-600 font-bold' : ''}>
                          {fechaEstimadaObj.toLocaleDateString('es-ES')}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="uppercase text-[10px] font-bold bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded-lg">
                          {item.garantia?.tipo || 'Efectivo'}
                        </span>
                        {item.garantia?.monto ? (
                          <span className="text-[10px] text-neutral-400 ml-1">
                            (Bs {parseFloat(item.garantia.monto).toFixed(2)})
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-neutral-800">
                        Bs {parseFloat(item.total_alquiler || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          isDevuelto 
                            ? 'bg-neutral-150 text-neutral-600' 
                            : estaAtrasado 
                              ? 'bg-red-50 text-red-600 border border-red-100' 
                              : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                        }`}>
                          {isDevuelto ? 'Devuelto' : estaAtrasado ? 'Atrasado' : 'Activo'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => setSelectedAlquilerDetalleId(id_alq)}
                            className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-all cursor-pointer"
                            title="Ver detalles"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={(e) => handleImprimirBoleta(id_alq, e)}
                            className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-all cursor-pointer"
                            title="Ver boleta"
                          >
                            <Printer size={13} />
                          </button>
                          {!isDevuelto && (
                            <button
                              onClick={() => setSelectedAlquilerDevolucion(item)}
                              className="w-7 h-7 p-0 rounded-lg flex items-center justify-center text-neutral-400 hover:text-[#E31E24] hover:bg-red-50 transition-all cursor-pointer"
                              title="Registrar devolución"
                            >
                              <Check size={13} strokeWidth={3} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {alquileres.map((item) => {
              const id = item.id || item.id_alquiler;
              const clienteNombre = item.cliente?.nombre || 'Cliente General';
              const clienteTel = item.cliente?.telefono || 'Sin teléfono';
              
              const fechaEstimadaObj = new Date(item.fecha_devolucion_estimada);
              const estaAtrasado = item.estado === 'atrasado' || 
                (item.estado === 'activo' && fechaEstimadaObj < new Date());

              const isDevuelto = item.estado === 'devuelto';

              // Prendas e imagen principal
              const detalles = item.detalles || [];
              const primeraPrendaObj = detalles[0]?.pieza;
              const primeraPrendaNombre = primeraPrendaObj?.producto?.nombre || primeraPrendaObj?.producto?.nombre_p || (primeraPrendaObj?.codigo_barra ? `Prenda (${primeraPrendaObj.codigo_barra})` : 'Prenda en alquiler');
              const primeraImagenUrl = primeraPrendaObj?.imagen_url || null;
              const cantidadPrendas = detalles.length;

              return (
                <div 
                  key={id}
                  className="bg-white rounded-2xl border border-neutral-200/80 overflow-hidden shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow group"
                >
                  {/* Imagen Compacta Arriba (~180px de alto, max 200px) */}
                  <div 
                    onClick={() => setSelectedAlquilerDetalleId(item.id_alquiler)}
                    className="relative h-44 sm:h-48 w-full overflow-hidden bg-[#F3F4F6] cursor-pointer flex items-center justify-center p-2"
                  >
                    <ContractCardImage src={primeraImagenUrl} alt={primeraPrendaNombre} />

                    {/* Badge de Estado Superpuesto Top-Right */}
                    <span className={`absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm leading-none flex items-center justify-center ${
                      isDevuelto 
                        ? 'bg-neutral-600' 
                        : estaAtrasado 
                          ? 'bg-red-600 animate-pulse' 
                          : 'bg-emerald-600'
                    }`}>
                      {isDevuelto ? 'Devuelto' : estaAtrasado ? 'Atrasado' : 'Activo'}
                    </span>

                    {/* Badge Multi-prenda Superpuesto Bottom-Left */}
                    {cantidadPrendas > 1 && (
                      <span className="absolute bottom-2.5 left-2.5 z-20 px-2 py-0.5 rounded-lg text-[8px] font-extrabold uppercase text-white bg-black/75 backdrop-blur-sm shadow-sm">
                        +{cantidadPrendas - 1} prenda(s) más
                      </span>
                    )}
                  </div>

                  {/* Body Details Compacto */}
                  <div 
                    onClick={() => setSelectedAlquilerDetalleId(item.id_alquiler)}
                    className="p-3 space-y-2 cursor-pointer flex-1 flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[9px] font-mono text-neutral-400 font-bold uppercase tracking-wider">CONTRATO #{id}</span>
                      <h3 className="text-xs font-extrabold text-neutral-800 line-clamp-1 group-hover:text-primary transition-colors mt-0.5">
                        {primeraPrendaNombre}
                      </h3>
                      <p className="text-[9px] text-neutral-400 font-bold mt-0.5">
                        {primeraPrendaObj?.talla || 'Talla única'} • {primeraPrendaObj?.color || 'Varios'}
                      </p>
                    </div>

                    {/* Detalle de cliente, fechas y garantía */}
                    <div className="space-y-1 text-[10px] font-semibold text-neutral-500 pt-1.5 border-t border-neutral-100">
                      <div className="flex items-center space-x-1.5">
                        <User size={11} className="text-neutral-400 shrink-0" />
                        <span className="truncate text-neutral-700 font-bold">{clienteNombre}</span>
                      </div>

                      <div className={`flex items-center space-x-1.5 ${estaAtrasado && !isDevuelto ? 'text-red-600 font-bold' : ''}`}>
                        <Calendar size={11} className={estaAtrasado && !isDevuelto ? 'text-red-600' : 'text-neutral-400'} />
                        <span>Devolución: {fechaEstimadaObj.toLocaleDateString('es-ES')}</span>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <Phone size={11} className="text-neutral-400 shrink-0" />
                        <span>{clienteTel}</span>
                      </div>

                      <div className="flex items-center space-x-1.5 truncate">
                        <ShieldCheck size={11} className="text-neutral-400 shrink-0" />
                        <span className="truncate">
                          Garantía: <strong className="uppercase">{item.garantia?.tipo || 'Efectivo'}</strong>
                          {item.garantia?.monto ? ` (Bs ${parseFloat(item.garantia.monto).toFixed(2)})` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Total Alquiler Destacado */}
                    <div className="pt-1.5 border-t border-neutral-100 flex items-center justify-between">
                      <span className="text-[9px] text-neutral-400 font-bold uppercase">Total Alquiler</span>
                      <span className="text-xs font-black text-neutral-900">Bs {parseFloat(item.total_alquiler || 0).toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Footer Actions Compacto */}
                  <div className="p-2.5 bg-neutral-50 border-t border-neutral-100 grid grid-cols-3 gap-1">
                    <button
                      onClick={() => setSelectedAlquilerDetalleId(item.id_alquiler)}
                      className="bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 font-bold py-1 px-1.5 rounded-lg text-[9px] flex items-center justify-center space-x-1 cursor-pointer transition-all"
                    >
                      <Eye size={11} className="text-neutral-500" />
                      <span>Detalles</span>
                    </button>

                    <button
                      onClick={(e) => handleImprimirBoleta(item.id_alquiler, e)}
                      className="bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 font-bold py-1 px-1.5 rounded-lg text-[9px] flex items-center justify-center space-x-1 cursor-pointer transition-all"
                    >
                      <Printer size={11} />
                      <span>Boleta</span>
                    </button>

                    {!isDevuelto ? (
                      <button
                        onClick={() => setSelectedAlquilerDevolucion(item)}
                        className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold py-1 px-1.5 rounded-lg text-[9px] flex items-center justify-center space-x-1 cursor-pointer transition-all shadow-sm"
                      >
                        <Check size={11} strokeWidth={3} />
                        <span>Devolver</span>
                      </button>
                    ) : (
                      <span className="text-[9px] font-bold text-emerald-600 flex items-center justify-center space-x-1 bg-emerald-50 rounded-lg py-1 border border-emerald-100">
                        <CheckCircle2 size={11} />
                        <span>Finalizado</span>
                      </span>
                    )}
                  </div>

                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-neutral-100 text-xs">
            <span className="text-[11px] font-semibold text-neutral-500">
              Mostrando <span className="font-bold text-neutral-800">{alquileres.length}</span> de <span className="font-bold text-neutral-800">{totalCount}</span> contratos de alquiler
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Number(page) <= 1 || loading}
                onClick={() => setPage(p => Math.max(1, Number(p) - 1))}
                className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:bg-neutral-50 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-all cursor-pointer bg-white"
                title="Página anterior"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="text-[11px] font-bold text-neutral-700 px-1">
                Página {Number(page)} de {Math.max(1, Number(totalPages))}
              </span>
              <button
                type="button"
                disabled={Number(page) >= Math.max(1, Number(totalPages)) || loading}
                onClick={() => setPage(p => Number(p) + 1)}
                className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:bg-neutral-50 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-all cursor-pointer bg-white"
                title="Página siguiente"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    )}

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
              Debe realizar la apertura de caja antes de registrar contratos de alquiler y cobros de garantía.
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
                navigate('/admin/caja');
              }}
              className="bg-[#E31E24] hover:bg-[#C6151B] text-white text-xs font-bold shadow-sm"
            >
              Ir a Abrir Caja
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 1: NUEVO ALQUILER */}
      <NuevoAlquilerModal
        isOpen={isNuevoModalOpen}
        onClose={() => setIsNuevoModalOpen(false)}
        onSuccess={() => {
          fetchAlquileres();
        }}
      />

      {/* MODAL 2: REGISTRAR DEVOLUCIÓN */}
      <DevolucionAlquilerModal
        isOpen={!!selectedAlquilerDevolucion}
        alquiler={selectedAlquilerDevolucion}
        onClose={() => setSelectedAlquilerDevolucion(null)}
        onSuccess={() => {
          setSelectedAlquilerDevolucion(null);
          fetchAlquileres();
        }}
      />

      {/* MODAL 3: DETALLE COMPLETO Y TIMELINE HISTÓRICO */}
      <DetalleAlquilerModal
        isOpen={!!selectedAlquilerDetalleId}
        alquilerId={selectedAlquilerDetalleId}
        onClose={() => setSelectedAlquilerDetalleId(null)}
      />

      {boletaUrl && (
        <BoletaModal
          isOpen={!!boletaUrl}
          url={boletaUrl}
          onClose={() => setBoletaUrl(null)}
          title="Boleta de Alquiler"
        />
      )}

    </div>
  );
};

export default AlquileresPage;
