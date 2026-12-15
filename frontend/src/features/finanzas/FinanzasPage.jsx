import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Card from '../../shared/ui/Card';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import http from '../../services/http/client';
import api from '../../services/http/api';
import { useToast } from '../../context/ToastContext';
import DateFilterBar from '../reportes/components/DateFilterBar';
import FinancieroTab from './components/FinancieroTab';
import MovimientosTab from './components/MovimientosTab';
import CategoriasTab from './components/CategoriasTab';
import { useReporteFinancieroV2 } from '../reportes/_hooks/useReportes';
import { useMovimientos, useCategoriasFinancieras, useCrearMovimiento, useCrearCategoria, useActualizarCategoria, useEliminarCategoria } from './_hooks/useFinanzas';
import { useMetodosPago } from '../ventas/_hooks/useVentas';

import useDebounce from '../../shared/hooks/useDebounce';
import { 
  Plus, 
  Wallet, 
  BookOpen,
  Tag,
  DollarSign,
  Edit2,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  Trash2
} from 'lucide-react';
import Modal from '../../shared/ui/Modal';
import ConfirmDialog from '../../shared/ui/ConfirmDialog';

const PERIOD_MAP = {
  'Hoy':         'hoy',
  'Esta Semana': 'esta_semana',
  'Este Mes':    'este_mes',
  'Este Año':    'este_anio',
  'Todo':        'todo',
};

const FinanzasPage = () => {
  const { tab = 'financiero' } = useParams();
  const navigate = useNavigate();

  // Tabs de Finanzas
  const tabs = [
    { key: 'financiero', label: 'Financiero', icon: DollarSign },
    { key: 'movimientos', label: 'Libro Diario', icon: BookOpen },
    { key: 'categorias', label: 'Categorías Financieras', icon: Tag },
  ];

  // ── Estado del filtro de fecha (para Financiero) ─────────────────────────────
  const [activePeriod, setActivePeriod] = useState('Este Mes');
  const [fechaInicio,  setFechaInicio]  = useState('');
  const [fechaFin,     setFechaFin]     = useState('');

  // ── Estados del Formulario de Nuevo Registro ─────────────────────────────────
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formTipo, setFormTipo] = useState('egreso');
  const [formCategoria, setFormCategoria] = useState('');
  const [formMonto, setFormMonto] = useState('');
  const [formDescripcion, setFormDescripcion] = useState('');
  const [formComprobante, setFormComprobante] = useState('');
  const [formFecha, setFormFecha] = useState(new Date().toISOString().split('T')[0]);
  const [formMetodoPago, setFormMetodoPago] = useState('');

  const [formError, setFormError] = useState(null);
  const [formSuccess, setFormSuccess] = useState(null);

  const crearMovimientoMutation = useCrearMovimiento();
  const metodosPagoQuery = useMetodosPago();
  const listMetodosPago = metodosPagoQuery.data?.data ?? metodosPagoQuery.data ?? [];

  const handleSaveMovimiento = (e) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!formCategoria || !formMonto || !formDescripcion) {
      setFormError('Por favor complete los campos obligatorios (*).');
      return;
    }
    crearMovimientoMutation.mutate({
      tipo: formTipo,
      id_movimiento: parseInt(formCategoria),
      monto: parseFloat(formMonto),
      descripcion: formDescripcion,
      numero_comprobante: null, // Forzar nulo para que el backend lo auto-genere
      fecha: formFecha || null,
      id_metodo_p: formMetodoPago ? parseInt(formMetodoPago) : null
    }, {
      onSuccess: () => {
        setFormSuccess('Movimiento registrado con éxito.');
        // Limpiar campos
        setFormCategoria('');
        setFormMonto('');
        setFormDescripcion('');
        setFormMetodoPago('');
        setTimeout(() => {
          setIsModalOpen(false);
          setFormSuccess(null);
        }, 1500);
      },
      onError: (err) => {
        const errMsg = err.response?.data?.message ?? err.message ?? 'Error desconocido';
        setFormError(errMsg);
      }
    });
  };

  // ── Estados del Formulario de Nueva Categoría ────────────────────────────────
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCategoria, setEditingCategoria] = useState(null);
  const [catNombre, setCatNombre] = useState('');
  const [catTipo, setCatTipo] = useState('egreso');
  const [catClasificacion, setCatClasificacion] = useState('corriente');
  const [catDescripcion, setCatDescripcion] = useState('');
  const [catError, setCatError] = useState(null);
  const [catSuccess, setCatSuccess] = useState(null);

  const crearCategoriaMutation = useCrearCategoria();
  const actualizarCategoriaMutation = useActualizarCategoria();
  const eliminarCategoriaMutation = useEliminarCategoria();


  const closeCatModal = () => {
    setIsCatModalOpen(false);
    setEditingCategoria(null);
    setCatNombre('');
    setCatTipo('egreso');
    setCatClasificacion('corriente');
    setCatDescripcion('');
    setCatError(null);
    setCatSuccess(null);
  };

  const handleEditCategoria = (cat) => {
    setEditingCategoria(cat);
    setCatNombre(cat.nombre);
    setCatTipo(cat.tipo ?? 'egreso');
    setCatClasificacion(cat.clasificacion ?? 'corriente');
    setCatDescripcion(cat.descripcion ?? '');
    setCatError(null);
    setCatSuccess(null);
    setIsCatModalOpen(true);
  };

  const handleSaveCategoria = (e) => {
    e.preventDefault();
    setCatError(null);
    setCatSuccess(null);

    if (!catNombre || !catTipo) {
      setCatError('Por favor complete los campos obligatorios (*).');
      return;
    }

    if (catTipo === 'egreso' && !catClasificacion) {
      setCatError('La clasificación contable es obligatoria para categorías de egreso (*).');
      return;
    }

    const payload = {
      nombre: catNombre,
      tipo: catTipo,
      clasificacion: catTipo === 'egreso' ? catClasificacion : null,
      descripcion: catDescripcion || null
    };

    if (editingCategoria) {
      actualizarCategoriaMutation.mutate({ id: editingCategoria.id, payload }, {
        onSuccess: () => {
          setCatSuccess('Categoría actualizada con éxito.');
          setTimeout(() => {
            closeCatModal();
          }, 1500);
        },
        onError: (err) => {
          const errMsg = err.response?.data?.message ?? err.message ?? 'Error desconocido';
          setCatError(errMsg);
        }
      });
    } else {
      crearCategoriaMutation.mutate(payload, {
        onSuccess: () => {
          setCatSuccess('Categoría creada con éxito.');
          setTimeout(() => {
            closeCatModal();
          }, 1500);
        },
        onError: (err) => {
          const errMsg = err.response?.data?.message ?? err.message ?? 'Error desconocido';
          setCatError(errMsg);
        }
      });
    }
  };

  const apiParams = useMemo(() => {
    const periodo = PERIOD_MAP[activePeriod] ?? 'este_mes';

    if (activePeriod === 'Personalizado' || periodo === 'personalizado') {
      return {
        periodo: 'personalizado',
        ...(fechaInicio && { fecha_desde: fechaInicio }),
        ...(fechaFin    && { fecha_hasta: fechaFin }),
      };
    }

    return {
      periodo,
    };
  }, [activePeriod, fechaInicio, fechaFin]);



  const handlePeriodChange = (period) => {
    setActivePeriod(period);
    setCurrentPage(1);
    if (period !== 'Personalizado') {
      setFechaInicio('');
      setFechaFin('');
    }
  };

  const handleFechaInicioChange = (val) => {
    setFechaInicio(val);
    setActivePeriod('Personalizado');
    setCurrentPage(1);
  };

  const handleFechaFinChange = (val) => {
    setFechaFin(val);
    setActivePeriod('Personalizado');
    setCurrentPage(1);
  };

  const financieroQuery = useReporteFinancieroV2(apiParams);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const movimientosQueryParams = useMemo(() => ({
    ...apiParams,
    buscar: debouncedSearch,
    page: currentPage,
    per_page: pageSize
  }), [apiParams, debouncedSearch, currentPage, pageSize]);

  const movimientosQuery = useMovimientos(movimientosQueryParams);
  const tblMovements = movimientosQuery.data?.data ?? [];
  const tblMeta = movimientosQuery.data?.meta ?? { current_page: 1, last_page: 1, total: 0, per_page: pageSize };

  useEffect(() => {
    if (movimientosQuery.error) {
      console.error("Error al cargar movimientos:", movimientosQuery.error);
    }
  }, [movimientosQuery.error]);

  const categoriasQuery = useCategoriasFinancieras();
  const listCategorias = categoriasQuery.data?.data ?? categoriasQuery.data ?? [];
  const { showToast } = useToast();

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    confirmText: 'Confirmar',
    cancelText: 'Cancelar',
    variant: 'danger',
    loading: false,
  });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));

  const handleDeleteCategoria = (cat) => {
    if (cat.es_sistema) {
      setConfirmState({
        isOpen: true,
        title: 'Esta categoría no se puede eliminar',
        message: `«${cat.nombre}» es una categoría del sistema. La usan procesos automáticos como el registro de ventas, compras y movimientos de caja, por lo que no puede eliminarse.`,
        confirmText: 'Entendido',
        cancelText: 'Cerrar',
        variant: 'warning',
        loading: false,
        onConfirm: () => closeConfirm()
      });
      return;
    }

    if ((cat.movimientos_count ?? 0) > 0) {
      setConfirmState({
        isOpen: true,
        title: 'Esta categoría no se puede eliminar',
        message: `«${cat.nombre}» tiene ${cat.movimientos_count} movimiento(s) financiero(s) registrado(s). Para eliminarla, primero deben eliminarse o reasignarse esos movimientos.`,
        confirmText: 'Entendido',
        cancelText: 'Cerrar',
        variant: 'warning',
        loading: false,
        onConfirm: () => closeConfirm()
      });
      return;
    }

    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de eliminar esta categoría?',
      message: `Está a punto de eliminar la categoría «${cat.nombre}» de forma definitiva. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar categoría',
      cancelText: 'Cancelar',
      variant: 'danger',
      loading: false,
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          await eliminarCategoriaMutation.mutateAsync(cat.id);
          showToast(`Categoría "${cat.nombre}" eliminada con éxito.`, 'success');
          closeConfirm();
        } catch (error) {
          const errMsg = error.response?.data?.message || 'Error al eliminar la categoría.';
          showToast(errMsg, 'error');
          closeConfirm();
        }
      }

    });
  };

  const kpis = financieroQuery.data?.kpis ?? null;
  const totalIngresosVal = kpis?.total_ingresos?.valor ?? kpis?.ingresos_totales?.amount ?? financieroQuery.data?.resumen_lateral?.total_ingresos ?? 0;
  const totalGastosVal   = kpis?.total_gastos?.valor ?? kpis?.gastos_operativos?.amount ?? financieroQuery.data?.resumen_lateral?.total_gastos ?? 0;
  const balanceNetoVal   = kpis?.balance_neto?.valor ?? kpis?.balance_neto?.amount ?? financieroQuery.data?.resumen_lateral?.balance_neto ?? 0;
  const varIngresosVal   = kpis?.total_ingresos?.variacion_pct ?? kpis?.ingresos_totales?.trend ?? null;
  const varGastosVal     = kpis?.total_gastos?.variacion_pct ?? kpis?.gastos_operativos?.trend ?? null;
  const varBalanceVal    = kpis?.balance_neto?.variacion_pct ?? kpis?.balance_neto?.trend ?? null;
  const evolucionMensual = financieroQuery.data?.evolucion_mensual ?? [];
  const moneda           = financieroQuery.data?.moneda ?? 'Bs';

  // Exportar Financiero
  const [exportingFormat, setExportingFormat] = useState(null);

  const handleExport = async (format) => {
    if (tab === 'movimientos' && format === 'pdf') {
      window.print();
      return;
    }

    try {
      setExportingFormat(format);
      const isMovimientos = tab === 'movimientos';
      const endpoint = isMovimientos ? `/finanzas/movimientos` : `/reportes/v2/financiero`;
      
      const params = {
        ...(isMovimientos ? movimientosQueryParams : apiParams),
        formato: format,
      };

      const response = await http.get(endpoint, {
        params,
        responseType: 'blob',
      });

      const contentDisposition = response.headers['content-disposition'];
      let filename = isMovimientos 
        ? `gianna_libro_diario_${apiParams.periodo || 'periodo'}.${format === 'pdf' ? 'pdf' : (format === 'xlsx' ? 'xlsx' : 'csv')}`
        : `reporte_financiero_${apiParams.periodo || 'periodo'}.${format === 'pdf' ? 'pdf' : (format === 'xlsx' ? 'xlsx' : 'csv')}`;
        
      if (contentDisposition) {
        const matches = /filename="([^"]+)"/.exec(contentDisposition);
        if (matches && matches[1]) {
          filename = matches[1];
        }
      }

      let mimeType = 'text/csv;charset=utf-8;';
      if (format === 'pdf') mimeType = 'application/pdf';
      if (format === 'xlsx') mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

      const blob = new Blob([response.data], { type: mimeType });
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      window.URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error('Error al exportar reporte:', error);
      showToast('Ocurrió un error al exportar el reporte. Por favor intente de nuevo.', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExportPdf   = () => handleExport('pdf');
  const handleExportExcel = () => handleExport('xlsx');



  return (
    <div className="space-y-3 font-sans select-none">
      
      {/* Encabezado de Sección */}
      <SectionHeader
        title="Finanzas & Contabilidad"
        subtitle="Gestión integral de pérdidas y ganancias, libro diario y clasificación contable."
        icon={Wallet}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Finanzas', path: '/admin/finanzas' },
          { label: tabs.find(t => t.key === tab)?.label || 'Sección' }
        ]}
        action={
          tab !== 'financiero' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-1.5 px-3.5 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all" onClick={() => setIsModalOpen(true)}>
                <Plus size={14} />
                <span>Nuevo Registro</span>
              </Button>
            </div>
          ) : null
        }
      />

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* BARRA DE FILTROS COMPARTIDA PARA FINANCIERO Y MOVIMIENTOS          */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {(tab === 'financiero' || tab === 'movimientos') && (
        <div className="mb-4">
          <DateFilterBar
            activePeriod={activePeriod}
            onPeriodChange={handlePeriodChange}
            fechaInicio={fechaInicio}
            setFechaInicio={handleFechaInicioChange}
            fechaFin={fechaFin}
            setFechaFin={handleFechaFinChange}
            onExportPdf={handleExportPdf}
            onExportExcel={handleExportExcel}
            isExportingPdf={exportingFormat === 'pdf'}
            isExportingExcel={exportingFormat === 'xlsx'}
            isLoading={financieroQuery.isFetching || (tab === 'movimientos' && movimientosQuery.isFetching)}
          />
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 1: REPORTE FINANCIERO (TRASLADADO DESDE REPORTES)            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {tab === 'financiero' && (
        <div className="space-y-4 animate-fade-in">
          <FinancieroTab
            isLoading={financieroQuery.isLoading}
            isFetching={financieroQuery.isFetching}
            data={financieroQuery.data}
            isError={financieroQuery.isError}
            apiParams={apiParams}
          />
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 2: LIBRO DIARIO (/finanzas/movimientos)                      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 2: LIBRO DIARIO (/finanzas/movimientos)                      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {tab === 'movimientos' && (
        <MovimientosTab
          moneda={moneda}
          totalIngresosVal={totalIngresosVal}
          totalGastosVal={totalGastosVal}
          balanceNetoVal={balanceNetoVal}
          varIngresosVal={varIngresosVal}
          varGastosVal={varGastosVal}
          varBalanceVal={varBalanceVal}
          evolucionMensual={evolucionMensual}
          movimientosQuery={movimientosQuery}
          tblMovements={tblMovements}
          tblMeta={tblMeta}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 3: CATEGORÍAS FINANCIERAS (/finanzas/categorias)            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {tab === 'categorias' && (
        <CategoriasTab
          categoriasQuery={categoriasQuery}
          listCategorias={listCategorias}
          setIsCatModalOpen={setIsCatModalOpen}
          onEditCategoria={handleEditCategoria}
          onDeleteCategoria={handleDeleteCategoria}
        />
      )}


      {/* ── Modal de Nuevo Registro de Movimiento ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="sm"
        title="Registrar Movimiento Financiero"
      
        footer={
          <div className="flex items-center justify-end space-x-2 w-full">
            <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-500 hover:bg-neutral-50 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
              form="form-movimiento"
                  disabled={crearMovimientoMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold disabled:opacity-50 cursor-pointer shadow-md shadow-red-500/10"
                >
                  {crearMovimientoMutation.isPending ? 'Guardando...' : 'Guardar Asiento'}
                </button>
          </div>
        }
      >
        <form id="form-movimiento" onSubmit={handleSaveMovimiento} className="space-y-3 text-xs">

            
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 font-bold leading-relaxed text-[11px] animate-pulse">
                ⚠️ {formError}
              </div>
            )}

            {formSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 font-bold text-[11px] animate-pulse">
                  {formSuccess}
              </div>
            )}

            {/* Tipo de movimiento */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Tipo de Registro *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormTipo('egreso');
                    setFormCategoria('');
                  }}
                  className={`py-2 rounded-xl border text-center font-extrabold transition-all cursor-pointer ${
                    formTipo === 'egreso' 
                      ? 'bg-rose-50 border-rose-200 text-rose-600 shadow-2xs' 
                      : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  EGRESO (Gasto / Pago)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormTipo('ingreso');
                    setFormCategoria('');
                  }}
                  className={`py-2 rounded-xl border text-center font-extrabold transition-all cursor-pointer ${
                    formTipo === 'ingreso' 
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-2xs' 
                      : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  INGRESO (Entrada)
                </button>
              </div>
            </div>

            {/* Categoría Financiera */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Categoría Financiera *</label>
              <select
                required
                value={formCategoria}
                onChange={(e) => setFormCategoria(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold"
              >
                <option value="">Seleccione una categoría...</option>
                {listCategorias
                  .filter((cat) => cat.tipo === formTipo)
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nombre} ({cat.clasificacion?.replace('_', ' ')})
                    </option>
                  ))}
              </select>
            </div>

            {/* Monto y Fecha */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-neutral-500 font-bold uppercase text-[10px]">Monto ({moneda}) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={formMonto}
                  onChange={(e) => setFormMonto(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-bold text-neutral-800"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-neutral-500 font-bold uppercase text-[10px]">Fecha de Registro *</label>
                <input
                  type="date"
                  required
                  value={formFecha}
                  onChange={(e) => setFormFecha(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold"
                />
              </div>
            </div>

            {/* Método de Pago y Nro Comprobante */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-neutral-500 font-bold uppercase text-[10px]">Método de Pago</label>
                <select
                  value={formMetodoPago}
                  onChange={(e) => setFormMetodoPago(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold"
                >
                  <option value="">Sin método asignado</option>
                  {listMetodosPago.map((mp) => (
                    <option key={mp.id_metodo_p} value={mp.id_metodo_p}>
                      {mp.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-neutral-500 font-bold uppercase text-[10px]">Nro Comprobante</label>
                <input
                  type="text"
                  disabled
                  value="AUTOMÁTICO (Auto-generado)"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-100 text-neutral-400 font-bold focus:outline-none"
                />
              </div>
            </div>

            {/* Descripción */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Descripción / Concepto *</label>
              <textarea
                required
                rows="2"
                placeholder="Detalle del movimiento contable..."
                value={formDescripcion}
                onChange={(e) => setFormDescripcion(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold"
              />
            </div>

            {/* Botones de acción */}
        </form>
      </Modal>
      {/* ── Modal de Nueva Categoría Financiera ── */}
      <Modal
        isOpen={isCatModalOpen}
        onClose={closeCatModal}
        size="sm"
        title={editingCategoria ? "Editar Categoría Financiera" : "Crear Categoría Financiera"}
      
        footer={
          <div className="flex items-center justify-end space-x-2 w-full">
            <button
                  type="button"
                  onClick={closeCatModal}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-500 hover:bg-neutral-50 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="form-categoria"
                  disabled={!catNombre || !catTipo || (catTipo === 'egreso' && !catClasificacion) || crearCategoriaMutation.isPending || actualizarCategoriaMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-900 text-white font-bold disabled:opacity-50 cursor-pointer shadow-md"
                >
                  {crearCategoriaMutation.isPending || actualizarCategoriaMutation.isPending ? 'Guardando...' : (editingCategoria ? 'Guardar Cambios' : 'Crear Categoría')}
                </button>
          </div>
        }
      >
        <form id="form-categoria" onSubmit={handleSaveCategoria} className="space-y-3 text-xs">

            
            {catError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 font-bold leading-relaxed text-[11px] animate-pulse">
                ⚠️ {catError}
              </div>
            )}

            {catSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 font-bold text-[11px] animate-pulse">
                ✅ {catSuccess}
              </div>
            )}

            {/* Nombre */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Nombre de la Categoría *</label>
              <input
                type="text"
                required
                placeholder="Ej: Insumos de Tienda, Comisiones..."
                value={catNombre}
                onChange={(e) => setCatNombre(e.target.value)}
                readOnly={editingCategoria?.es_sistema}
                className={`w-full px-3 py-2 border rounded-xl focus:outline-none font-semibold ${
                  editingCategoria?.es_sistema 
                    ? 'bg-neutral-50 border-neutral-200 text-neutral-500 cursor-not-allowed' 
                    : 'bg-neutral-50 border-neutral-200 focus:border-neutral-400'
                }`}
              />
              {editingCategoria?.es_sistema && (
                <p className="text-[10px] text-neutral-500 leading-tight">
                  El nombre de las categorías del sistema no se puede modificar porque procesos automáticos las identifican por su nombre.
                </p>
              )}
            </div>

            {/* Tipo */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Tipo de Movimiento *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCatTipo('egreso')}
                  className={`py-2 rounded-xl border text-center font-extrabold transition-all cursor-pointer ${
                    catTipo === 'egreso' 
                      ? 'bg-rose-50 border-rose-200 text-rose-600 shadow-2xs' 
                      : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  EGRESO (Gasto)
                </button>
                <button
                  type="button"
                  onClick={() => setCatTipo('ingreso')}
                  className={`py-2 rounded-xl border text-center font-extrabold transition-all cursor-pointer ${
                    catTipo === 'ingreso' 
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-2xs' 
                      : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  INGRESO (Entrada)
                </button>
              </div>
            </div>

            {/* Clasificación Contable (solo si es egreso) */}
            {catTipo === 'egreso' && (
              <div className="space-y-1 animate-fade-in">
                <label className="block text-neutral-500 font-bold uppercase text-[10px]">Clasificación Contable *</label>
                <select
                  value={catClasificacion}
                  onChange={(e) => setCatClasificacion(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold"
                >
                  <option value="corriente">Gasto Corriente (Operativo)</option>
                  <option value="no_corriente">Gasto No Corriente (Inversión / Activos)</option>
                  <option value="retiro_personal">Retiro Personal (Retiros del Dueño)</option>
                </select>
              </div>
            )}

            {/* Descripción */}
            <div className="space-y-1">
              <label className="block text-neutral-500 font-bold uppercase text-[10px]">Descripción (Opcional)</label>
              <textarea
                rows="2"
                placeholder="Descripción o detalle extra de esta categoría..."
                value={catDescripcion}
                onChange={(e) => setCatDescripcion(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-200 rounded-xl bg-neutral-50 focus:outline-none focus:border-neutral-400 font-semibold resize-none"
              />
            </div>

            {/* Botones de acción */}
        </form>
      </Modal>

      <ConfirmDialog {...confirmState} onClose={closeConfirm} />
    </div>
  );
};

export default FinanzasPage;
