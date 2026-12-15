import React, { useState } from 'react';
import Button from '../../../shared/ui/Button';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';
import { Database, Download, UploadCloud } from 'lucide-react';
import ConfirmDialog from '../../../shared/ui/ConfirmDialog';

const RespaldoTab = () => {
  const { showToast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    loading: false,
  });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));

  const handleExportarBackup = async () => {
    setExporting(true);
    try {
      const response = await api.configuracion.respaldo.exportar();
      if (response.data?.success) {
        const fileResponse = await api.configuracion.respaldo.descargar(response.data.filename);
        
        const blob = new Blob([fileResponse.data], { type: 'application/sql' });
        const url = window.URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', response.data.filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        
        showToast("Respaldo SQL descargado con éxito.", "success");
      } else {
        showToast(response.data?.message || "Error al exportar respaldo SQL.", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Error de conexión al generar el respaldo SQL.", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleImportarBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const inputElement = e.target;

    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de restaurar la base de datos desde este script SQL?',
      message: '¡CUIDADO! Esta acción ejecutará el script SQL y sobrescribirá los datos del sistema. Esta acción es irreversible.',
      confirmText: 'Restaurar base de datos',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        setImporting(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
          const response = await api.configuracion.respaldo.importar(formData);
          if (response.data?.success) {
            showToast("Base de datos restaurada con éxito desde el script SQL.", "success");
            setTimeout(() => {
              window.location.reload();
            }, 1500);
          } else {
            showToast(response.data?.message || "Error al importar el archivo SQL.", "error");
          }
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "Error de conexión al importar el respaldo.";
          showToast(msg, "error");
        } finally {
          setImporting(false);
          inputElement.value = '';
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-lg font-bold text-neutral-800 tracking-tight">Respaldo y Restauración SQL</h2>
        <p className="text-xs text-neutral-400 mt-0.5">Control de copias de seguridad físicas en script SQL (.sql) y restauración del motor de base de datos.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Export Panel Card */}
        <div className="p-6 rounded-2xl border border-neutral-100 bg-white shadow-sm flex flex-col justify-between items-center text-center space-y-4 h-60">
          <div className="w-full text-left">
            <h3 className="text-sm font-bold text-neutral-800 tracking-tight">Exportar Script SQL</h3>
            <p className="text-[10px] text-neutral-400 font-medium mt-0.5">Descarga un volcado completo de la base de datos en formato script SQL (.sql).</p>
          </div>
          
          <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <Database size={20} />
          </div>

          <Button 
            onClick={handleExportarBackup}
            disabled={exporting}
            className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer disabled:opacity-50"
          >
            <Download size={14} className={exporting ? 'animate-bounce' : ''} />
            <span>{exporting ? 'Generando SQL...' : 'Descargar Script SQL'}</span>
          </Button>
        </div>

        {/* Import Panel Card */}
        <div className="p-6 rounded-2xl border border-neutral-100 bg-white shadow-sm flex flex-col justify-between items-center text-center space-y-4 h-60">
          <div className="w-full text-left">
            <h3 className="text-sm font-bold text-neutral-800 tracking-tight">Importar Script SQL</h3>
            <p className="text-[10px] text-neutral-400 font-medium mt-0.5">Restaure la base de datos a partir de un archivo de script SQL (.sql).</p>
          </div>
          
          {/* Upload drag drop */}
          <label className="w-full border-2 border-dashed border-neutral-200 rounded-xl p-3 flex flex-col items-center justify-center hover:border-primary transition-all cursor-pointer bg-neutral-50/50">
            <UploadCloud size={20} className={`text-neutral-400 ${importing ? 'animate-bounce' : 'animate-pulse'}`} />
            <p className="text-[9px] text-neutral-500 mt-1 font-bold">
              {importing ? 'Ejecutando script y restaurando...' : 'Haz clic para seleccionar tu script SQL (.sql)'}
            </p>
            <input
              type="file"
              accept=".sql,.json"
              onChange={handleImportarBackup}
              disabled={importing}
              className="hidden"
            />
          </label>
        </div>

      </div>

      {confirmState.isOpen && (
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          onClose={closeConfirm}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          message={confirmState.message}
          confirmText={confirmState.confirmText}
          loading={confirmState.loading}
        />
      )}
    </div>
  );
};

export default RespaldoTab;
