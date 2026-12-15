import React from 'react';
import { useParams, useLocation } from 'react-router-dom';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { Settings } from 'lucide-react';

// Subcomponents
import TiendaTab from './components/TiendaTab';
import UsuariosTab from './components/UsuariosTab';
import CategoriasTab from './components/CategoriasTab';
import RespaldoTab from './components/RespaldoTab';
import AuditoriaTab from './components/AuditoriaTab';
import AparienciaTab from './components/AparienciaTab';

const ConfiguracionPage = () => {
  const { configTab } = useParams();
  const { pathname } = useLocation();
  const activeTab = pathname.includes('/configuracion/auditoria')
    ? 'auditoria'
    : pathname.includes('/configuracion/apariencia')
    ? 'apariencia'
    : (configTab || 'tienda');

  return (
    <div className="space-y-3 font-sans select-none">
      {/* Section Header */}
      <SectionHeader
        title="Ajustes del Sistema"
        subtitle="Gestión global de parámetros de tienda, apariencia y contenido visual, accesos y backups."
        icon={Settings}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Configuración', path: '/admin/configuracion' },
          {
            label:
              activeTab === 'tienda'
                ? 'Tienda'
                : activeTab === 'apariencia'
                ? 'Apariencia y Contenido'
                : activeTab === 'usuarios'
                ? 'Usuarios'
                : activeTab === 'categorias'
                ? 'Categorías'
                : activeTab === 'respaldo'
                ? 'Respaldo'
                : activeTab === 'auditoria'
                ? 'Auditoría'
                : 'Sistema',
          },
        ]}
      />

      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 space-y-4">
          {activeTab === 'tienda' && <TiendaTab />}
          {activeTab === 'apariencia' && <AparienciaTab />}
          {activeTab === 'usuarios' && <UsuariosTab />}
          {activeTab === 'categorias' && <CategoriasTab />}
          {activeTab === 'respaldo' && <RespaldoTab />}
          {activeTab === 'auditoria' && <AuditoriaTab />}
        </div>
      </div>
    </div>
  );
};

export default ConfiguracionPage;
