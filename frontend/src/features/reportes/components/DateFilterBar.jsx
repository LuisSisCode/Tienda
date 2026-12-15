import React, { useState } from 'react';
import { Calendar, FileText, FileSpreadsheet, RefreshCw, Filter } from 'lucide-react';
import Button from '../../../shared/ui/Button';

/**
 * Reusable Date Filter Bar with Pill selection and PDF/Excel export buttons
 */
const DateFilterBar = ({
  activePeriod = 'Este Mes',
  onPeriodChange,
  fechaInicio,
  setFechaInicio,
  fechaFin,
  setFechaFin,
  onExportPdf,
  onExportExcel,
  isExportingPdf = false,
  isExportingExcel = false,
  isLoading,
  onToggleLoading,
  className = '',
}) => {
  const periods = ['Hoy', 'Esta Semana', 'Este Mes', 'Este Año', 'Todo'];
  const [showCustomDates, setShowCustomDates] = useState(false);

  return (
    <div className={`bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-2xs space-y-3 ${className}`}>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Left: Pill Buttons for Quick Date Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider mr-1 flex items-center space-x-1">
            <Calendar size={13} className="text-blue-600" />
            <span>Período:</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-neutral-100/90 rounded-2xl border border-neutral-200/50">
            {periods.map((period) => {
              const isActive = activePeriod === period;
              return (
                <button
                  key={period}
                  type="button"
                  onClick={() => {
                    onPeriodChange && onPeriodChange(period);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer select-none ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-neutral-600 hover:text-neutral-900 hover:bg-white/80'
                  }`}
                >
                  {period}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowCustomDates(!showCustomDates)}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 underline px-2 py-1 flex items-center space-x-1 cursor-pointer"
          >
            <Filter size={13} />
            <span>{showCustomDates ? 'Ocultar Rango' : 'Rango Personalizado'}</span>
          </button>
        </div>

        {/* Right: Export Buttons + Skeleton toggle */}
        <div className="flex items-center space-x-2 shrink-0 no-print">
          {onToggleLoading && (
            <button
              type="button"
              onClick={onToggleLoading}
              title="Simular Estado de Carga (Skeletons)"
              className={`p-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center space-x-1 ${
                isLoading 
                  ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse' 
                  : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
              }`}
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{isLoading ? 'Cargando...' : 'Ver Skeleton'}</span>
            </button>
          )}

          <Button
            type="button"
            onClick={onExportPdf}
            disabled={isExportingPdf}
            variant="outline"
            className={`bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border-rose-200 text-xs py-1.5 px-3 rounded-xl font-bold transition-all flex items-center space-x-1.5 shadow-2xs ${isExportingPdf ? 'opacity-70 cursor-wait' : 'cursor-pointer'}`}
          >
            {isExportingPdf ? <RefreshCw size={14} className="animate-spin" /> : <FileText size={14} />}
            <span>{isExportingPdf ? 'Generando...' : 'PDF'}</span>
          </Button>

          <Button
            type="button"
            onClick={onExportExcel}
            disabled={isExportingExcel}
            variant="outline"
            className={`bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border-emerald-200 text-xs py-1.5 px-3 rounded-xl font-bold transition-all flex items-center space-x-1.5 shadow-2xs ${isExportingExcel ? 'opacity-70 cursor-wait' : 'cursor-pointer'}`}
          >
            {isExportingExcel ? <RefreshCw size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
            <span>{isExportingExcel ? 'Generando...' : 'Excel'}</span>
          </Button>
        </div>
      </div>

      {/* Expandable Custom Date Range Inputs */}
      {showCustomDates && (
        <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center gap-3 animate-fade-in">
          <div className="flex items-center space-x-2">
            <label className="text-[11px] font-bold text-neutral-600 uppercase">Desde:</label>
            <input
              type="date"
              value={fechaInicio || '2026-07-01'}
              onChange={(e) => setFechaInicio && setFechaInicio(e.target.value)}
              className="px-3 py-1.5 border border-neutral-200 rounded-xl bg-neutral-50 text-xs font-semibold text-neutral-700 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            <label className="text-[11px] font-bold text-neutral-600 uppercase">Hasta:</label>
            <input
              type="date"
              value={fechaFin || '2026-07-31'}
              onChange={(e) => setFechaFin && setFechaFin(e.target.value)}
              className="px-3 py-1.5 border border-neutral-200 rounded-xl bg-neutral-50 text-xs font-semibold text-neutral-700 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <span className="text-xs text-neutral-400 font-medium italic">
            Filtro activo aplicado sobre la base de datos
          </span>
        </div>
      )}
    </div>
  );
};

export default DateFilterBar;
