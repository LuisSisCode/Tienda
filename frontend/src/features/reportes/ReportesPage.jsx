import React, { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { TrendingUp } from 'lucide-react';
import http from '../../services/http/client';

import { useToast } from '../../context/ToastContext';
import DateFilterBar from './components/DateFilterBar';
import ResumenTab from './components/ResumenTab';
import VentasTab from './components/VentasTab';
import AlquileresTab from './components/AlquileresTab';
import ProductosTab from './components/ProductosTab';
import { useReporteVentasV2, useReporteAlquileresV2, useReporteResumenV2 } from './_hooks/useReportes';

// ── Mapa: label visual del pill → valor de `periodo` que entiende la API ──────
const PERIOD_MAP = {
  'Hoy':         'hoy',
  'Esta Semana': 'esta_semana',
  'Este Mes':    'este_mes',
  'Este Año':    'este_anio',
  'Todo':        'todo',
};

const ReportesPage = () => {
  const { tab = 'resumen' } = useParams();
  const { showToast } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  // ── Estado del filtro de fecha ──────────────────────────────────────────────
  const [activePeriod, setActivePeriod] = useState('Este Mes');
  const [fechaInicio,  setFechaInicio]  = useState('');
  const [fechaFin,     setFechaFin]     = useState('');

  const [selectedInventarioId, setSelectedInventarioId] = useState(null);

  // ── Parámetros de API derivados del estado del filtro ──────────────────────
  const apiParams = useMemo(() => {
    const periodo = PERIOD_MAP[activePeriod] ?? 'este_mes';

    if (periodo === 'todo' || activePeriod === 'Personalizado') {
      return {
        periodo: 'personalizado',
        ...(fechaInicio && { fecha_desde: fechaInicio }),
        ...(fechaFin    && { fecha_hasta: fechaFin }),
      };
    }

    return { periodo };
  }, [activePeriod, fechaInicio, fechaFin]);

  // Handlers de período
  const handlePeriodChange = (period) => {
    setActivePeriod(period);
    if (period !== 'Personalizado') {
      setFechaInicio('');
      setFechaFin('');
    }
  };

  const handleFechaInicioChange = (val) => {
    setFechaInicio(val);
    setActivePeriod('Personalizado');
  };

  const handleFechaFinChange = (val) => {
    setFechaFin(val);
    setActivePeriod('Personalizado');
  };

  // ── Fetches de APIs v2 ──────────────────────────────────────────────────────
  const resumenQuery    = useReporteResumenV2(apiParams);
  const ventasQuery     = useReporteVentasV2(apiParams);
  const alquileresQuery = useReporteAlquileresV2(apiParams);

  // ── Normalización de tab activo ────────────────────────────────────────────
  const getNormalizedTab = () => {
    if (tab === 'comercial') return 'ventas';
    if (tab === 'categorias') return 'productos';
    return tab;
  };

  const currentTabKey = getNormalizedTab();

  // ── Exportación PDF / Excel (CSV) ─────────────────────────────────────────
  const handleExport = async (format = 'pdf') => {
    if (currentTabKey !== 'resumen' && currentTabKey !== 'ventas' && currentTabKey !== 'alquileres' && currentTabKey !== 'productos') {
      showToast('La exportación para esta pestaña estará disponible próximamente.', 'info');
      return;
    }

    try {
      setIsExporting(true);
      const endpoint = `/reportes/v2/${currentTabKey}`;
      const params = {
        ...apiParams,
        ...(currentTabKey === 'productos' && selectedInventarioId && { id_inventario: selectedInventarioId }),
        formato: format,
      };

      const response = await http.get(endpoint, {
        params,
        responseType: 'blob',
      });

      const contentDisposition = response.headers['content-disposition'];
      let filename = `reporte_${currentTabKey}_${apiParams.periodo || 'periodo'}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
      if (contentDisposition) {
        const matches = /filename="([^"]+)"/.exec(contentDisposition);
        if (matches && matches[1]) {
          filename = matches[1];
        }
      }

      const blob = new Blob([response.data], {
        type: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      window.URL.revokeObjectURL(link.href);
      
      showToast('Reporte generado y descargado exitosamente.', 'success');
    } catch (error) {
      console.error('Error al exportar reporte:', error);
      showToast('Ocurrió un error al generar el reporte. Por favor intente de nuevo.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf   = () => handleExport('pdf');
  const handleExportExcel = () => handleExport('xlsx');

  return (
    <div className="space-y-4 font-sans select-none pb-8">
      
      {/* Encabezado de Sección */}
      <SectionHeader
        title="Reportes y Análisis"
        subtitle="Módulo ejecutivo de analítica comercial, ventas, alquileres e inventarios."
        icon={TrendingUp}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Reportes y Análisis', path: '/admin/reportes' },
        ]}
      />

      {/* ── Barra Superior de Filtros de Fecha (compartida por TODAS las vistas) */}
      <DateFilterBar
        activePeriod={activePeriod}
        onPeriodChange={handlePeriodChange}
        fechaInicio={fechaInicio}
        setFechaInicio={handleFechaInicioChange}
        fechaFin={fechaFin}
        setFechaFin={handleFechaFinChange}
        onExportPdf={handleExportPdf}
        onExportExcel={handleExportExcel}
        isLoading={resumenQuery.isFetching || ventasQuery.isFetching || alquileresQuery.isFetching || isExporting}
      />

      {/* ── Renderizado Dinámico controlado por el Sidebar ──────────────────── */}
      {currentTabKey === 'resumen' && (
        <ResumenTab
          isLoading={resumenQuery.isLoading}
          isFetching={resumenQuery.isFetching}
          data={resumenQuery.data}
          isError={resumenQuery.isError}
        />
      )}

      {currentTabKey === 'ventas' && (
        <VentasTab
          isLoading={ventasQuery.isLoading}
          isFetching={ventasQuery.isFetching}
          data={ventasQuery.data}
          isError={ventasQuery.isError}
          apiParams={apiParams}
        />
      )}

      {currentTabKey === 'alquileres' && (
        <AlquileresTab
          isLoading={alquileresQuery.isLoading}
          isFetching={alquileresQuery.isFetching}
          data={alquileresQuery.data}
          isError={alquileresQuery.isError}
          apiParams={apiParams}
        />
      )}

      {currentTabKey === 'productos' && (
        <ProductosTab
          apiParams={apiParams}
          selectedInventarioId={selectedInventarioId}
          onSelectInventarioId={setSelectedInventarioId}
        />
      )}

    </div>
  );
};

export default ReportesPage;
