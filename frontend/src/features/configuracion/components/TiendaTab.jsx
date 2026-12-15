import React, { useState, useEffect } from 'react';
import Card from '../../../shared/ui/Card';
import Button from '../../../shared/ui/Button';
import Input from '../../../shared/ui/Input';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';
import { invalidateTicketConfigCache } from '../../../shared/components/ui/ticketConfigCache';
import {
  Save,
  MapPin,
  Link2,
  Phone,
  Mail,
  Clock,
  Navigation,
  Calendar,
  CheckSquare,
  Square,
  Pencil,
  X,
  FileText,
  Printer
} from 'lucide-react';

// Custom SVG Brand Icons to bypass old package version limitations
const FacebookIcon = ({ size = 16, className = "" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const InstagramIcon = ({ size = 16, className = "" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const TikTokIcon = ({ size = 16, className = "" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
);

const YoutubeIcon = ({ size = 16, className = "" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
  </svg>
);

// Formateador a 12 horas con complemento AM / PM
export const formatTo12Hour = (timeStr) => {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr ? mStr.padStart(2, '0') : '00';
  if (isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  h = h ? h : 12;
  const hFormatted = String(h).padStart(2, '0');
  return `${hFormatted}:${m} ${ampm}`;
};

const TiendaTab = () => {
  const { showToast } = useToast();
  const [config, setConfig] = useState({
    nombre_tienda: 'GIANNA MODA',
    ciudad: '',
    instagram: '',
    facebook: '',
    tiktok: '',
    youtube: '',
    direccion: '',
    telefono: '',
    web: '',
    email: '',
    nit: '',
    coordenadas: '',
    hora_apertura: '09:00',
    hora_cierre: '20:00',
    atiende_sabado: 'true',
    atiende_domingo: 'false',
    dias_atencion: 'lunes,martes,miercoles,jueves,viernes,sabado',
    horario_atencion: '',
  });
  const [backupConfig, setBackupConfig] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Genera un texto resumen amigable de horario con complemento AM y PM
  const generarTextoHorario = (apertura, cierre, tieneLunVie, tieneSab, tieneDom) => {
    if (!apertura || !cierre || (!tieneLunVie && !tieneSab && !tieneDom)) {
      return 'Cerrado temporalmente';
    }

    const apertura12 = formatTo12Hour(apertura);
    const cierre12 = formatTo12Hour(cierre);

    let rangoDias = '';
    if (tieneLunVie && tieneSab && tieneDom) {
      rangoDias = 'Lunes a Domingo';
    } else if (tieneLunVie && tieneSab && !tieneDom) {
      rangoDias = 'Lunes a Sábado';
    } else if (tieneLunVie && !tieneSab && !tieneDom) {
      rangoDias = 'Lunes a Viernes';
    } else {
      const partes = [];
      if (tieneLunVie) partes.push('Lun-Vie');
      if (tieneSab) partes.push('Sábados');
      if (tieneDom) partes.push('Domingos');
      rangoDias = partes.join(' y ');
    }

    let texto = `${rangoDias} de ${apertura12} a ${cierre12}`;
    if (!tieneDom && (tieneLunVie || tieneSab)) {
      texto += ' (Domingos cerrado)';
    } else if (!tieneSab && !tieneDom && tieneLunVie) {
      texto += ' (Fines de semana cerrado)';
    }
    return texto;
  };

  const loadConfigFromDB = () => {
    setLoading(true);
    api.configuracion.configuraciones.listar()
      .then(res => {
        const list = res.data?.data || res.data || [];
        const mapped = {};
        if (Array.isArray(list)) {
          list.forEach(item => {
            if (item && item.clave) {
              mapped[item.clave] = item.valor || '';
            }
          });
        }
        setConfig(prev => {
          const merged = { ...prev, ...mapped };
          const dias = (merged.dias_atencion || '').split(',').map(d => d.trim()).filter(Boolean);
          const tieneLunVie = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'].some(d => dias.includes(d));
          const tieneSab = dias.includes('sabado') || merged.atiende_sabado === 'true';
          const tieneDom = dias.includes('domingo') || merged.atiende_domingo === 'true';

          merged.horario_atencion = generarTextoHorario(
            merged.hora_apertura || '09:00',
            merged.hora_cierre || '20:00',
            tieneLunVie,
            tieneSab,
            tieneDom
          );
          setBackupConfig(merged);
          return merged;
        });
      })
      .catch(err => {
        console.error("Error al cargar configuración:", err);
        const msg = err.response?.data?.message || err.message || "Error al cargar la configuración de la base de datos.";
        showToast(msg, "error");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadConfigFromDB();
  }, []);

  const handleStartEdit = () => {
    setBackupConfig({ ...config });
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    if (backupConfig) {
      setConfig({ ...backupConfig });
    }
    setIsEditing(false);
  };

  const handleConfigChange = (key, value) => {
    if (!isEditing) return;
    setConfig(prev => {
      const updated = { ...prev, [key]: value };
      const dias = (updated.dias_atencion || '').split(',').map(d => d.trim()).filter(Boolean);
      const tieneLunVie = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'].some(d => dias.includes(d));
      const tieneSab = dias.includes('sabado') || updated.atiende_sabado === 'true';
      const tieneDom = dias.includes('domingo') || updated.atiende_domingo === 'true';

      updated.horario_atencion = generarTextoHorario(
        updated.hora_apertura || '09:00',
        updated.hora_cierre || '20:00',
        tieneLunVie,
        tieneSab,
        tieneDom
      );
      return updated;
    });
  };

  const currentDias = (config.dias_atencion || '').split(',').map(d => d.trim()).filter(Boolean);
  const atiendeLunVie = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'].some(d => currentDias.includes(d));
  const atiendeSab = currentDias.includes('sabado') || config.atiende_sabado === 'true';
  const atiendeDom = currentDias.includes('domingo') || config.atiende_domingo === 'true';

  // Toggle para Lunes a Viernes completo
  const toggleLunVie = () => {
    if (!isEditing) return;
    const nextLunVie = !atiendeLunVie;
    let diasBase = currentDias.filter(d => d === 'sabado' || d === 'domingo');
    if (nextLunVie) {
      diasBase = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', ...diasBase];
    }
    const newDiasStr = diasBase.join(',');
    const nuevoHorario = generarTextoHorario(config.hora_apertura, config.hora_cierre, nextLunVie, atiendeSab, atiendeDom);

    setConfig(prev => ({
      ...prev,
      dias_atencion: newDiasStr,
      horario_atencion: nuevoHorario,
    }));
  };

  // Toggle para Sábado
  const toggleSabado = () => {
    if (!isEditing) return;
    const nextSab = !atiendeSab;
    let diasBase = currentDias.filter(d => d !== 'sabado');
    if (nextSab) {
      diasBase.push('sabado');
    }
    const newDiasStr = diasBase.join(',');
    const nuevoHorario = generarTextoHorario(config.hora_apertura, config.hora_cierre, atiendeLunVie, nextSab, atiendeDom);

    setConfig(prev => ({
      ...prev,
      dias_atencion: newDiasStr,
      atiende_sabado: nextSab ? 'true' : 'false',
      horario_atencion: nuevoHorario,
    }));
  };

  // Toggle para Domingo
  const toggleDomingo = () => {
    if (!isEditing) return;
    const nextDom = !atiendeDom;
    let diasBase = currentDias.filter(d => d !== 'domingo');
    if (nextDom) {
      diasBase.push('domingo');
    }
    const newDiasStr = diasBase.join(',');
    const nuevoHorario = generarTextoHorario(config.hora_apertura, config.hora_cierre, atiendeLunVie, atiendeSab, nextDom);

    setConfig(prev => ({
      ...prev,
      dias_atencion: newDiasStr,
      atiende_domingo: nextDom ? 'true' : 'false',
      horario_atencion: nuevoHorario,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const keysToSave = Object.keys(config).filter(key =>
        !backupConfig || backupConfig[key] !== config[key]
      );
      const targetKeys = keysToSave.length > 0 ? keysToSave : Object.keys(config);

      await Promise.all(targetKeys.map(key =>
        api.configuracion.configuraciones.actualizar(key, config[key])
      ));
      setBackupConfig({ ...config });
      setIsEditing(false);
      invalidateTicketConfigCache();
      showToast("Configuración de la tienda y horario de atención guardados con éxito.", "success");
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message || "Error al guardar la configuración en la base de datos.";
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  const horaApertura12 = formatTo12Hour(config.hora_apertura || '09:00');
  const horaCierre12 = formatTo12Hour(config.hora_cierre || '20:00');

  return (
    <div className="space-y-6 animate-fade-in relative min-h-[250px]">
      {loading && (
        <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center z-10 rounded-xl">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Cargando datos...</p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-800 tracking-tight">Datos de la Tienda y Horarios</h2>
          <p className="text-xs text-neutral-400 mt-0.5">Gestione el horario comercial oficial de la tienda física, días de atención y datos de contacto.</p>
        </div>

        {/* Acciones de Edición / Guardar */}
        <div className="flex items-center gap-2">
          {!isEditing ? (
            <Button
              onClick={handleStartEdit}
              disabled={loading}
              className="bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Pencil size={14} />
              <span>Editar Configuración</span>
            </Button>
          ) : (
            <>
              <Button
                onClick={handleCancelEdit}
                disabled={saving}
                variant="outline"
                className="border-neutral-300 text-neutral-600 hover:bg-neutral-100 font-bold text-xs py-2 px-3 rounded-xl flex items-center space-x-1 transition-all cursor-pointer"
              >
                <X size={14} />
                <span>Cancelar</span>
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || loading}
                className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer disabled:opacity-50"
              >
                <Save size={14} />
                <span>{saving ? 'Guardando...' : 'Guardar Configuración'}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">

          {/* ─── SECCIÓN HORARIO DE ATENCIÓN DE TIENDA FÍSICA ─────────────────── */}
          <Card
            title="Horario de Atención de la Tienda Física"
            subtitle="Configure las horas de apertura, cierre y días hábiles con un solo clic"
            icon={Clock}
          >
            <div className="space-y-5 text-neutral-700">

              {/* ── Fila unificada de Horas de Apertura/Cierre y Días de Atención ── */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">

                {/* Hora de Apertura */}
                <div className="md:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-neutral-700 flex items-center space-x-1.5">
                      <Clock size={13} className="text-emerald-500" />
                      <span>Apertura *</span>
                    </label>
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {horaApertura12}
                    </span>
                  </div>
                  <input
                    type="time"
                    required
                    disabled={!isEditing}
                    value={config.hora_apertura || '09:00'}
                    onChange={(e) => handleConfigChange('hora_apertura', e.target.value)}
                    className={`w-full p-2.5 border rounded-xl font-bold text-xs outline-none transition-all ${isEditing
                        ? 'border-neutral-300 bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary text-neutral-900 cursor-pointer'
                        : 'border-neutral-200 bg-neutral-100/70 text-neutral-500 cursor-not-allowed'
                      }`}
                  />
                </div>

                {/* Hora de Cierre */}
                <div className="md:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-neutral-700 flex items-center space-x-1.5">
                      <Clock size={13} className="text-amber-500" />
                      <span>Cierre *</span>
                    </label>
                    <span className="text-[10px] font-black text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                      {horaCierre12}
                    </span>
                  </div>
                  <input
                    type="time"
                    required
                    disabled={!isEditing}
                    value={config.hora_cierre || '20:00'}
                    onChange={(e) => handleConfigChange('hora_cierre', e.target.value)}
                    className={`w-full p-2.5 border rounded-xl font-bold text-xs outline-none transition-all ${isEditing
                        ? 'border-neutral-300 bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary text-neutral-900 cursor-pointer'
                        : 'border-neutral-200 bg-neutral-100/70 text-neutral-500 cursor-not-allowed'
                      }`}
                  />
                </div>

                {/* Días de Atención en la misma fila */}
                <div className="md:col-span-6">
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center space-x-1.5">
                    <Calendar size={13} className="text-primary" />
                    <span>Días de Atención en Tienda *</span>
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    {/* Botón 1: Lunes a Viernes */}
                    <button
                      type="button"
                      disabled={!isEditing}
                      onClick={toggleLunVie}
                      className={`flex items-center justify-center space-x-1.5 py-2.5 px-2 rounded-xl border-2 text-xs font-black transition-all ${!isEditing
                          ? atiendeLunVie
                            ? 'border-primary/50 bg-primary/40 text-white cursor-not-allowed'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed'
                          : atiendeLunVie
                            ? 'border-primary bg-primary text-white shadow-sm shadow-primary/20 cursor-pointer'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-500 hover:border-neutral-300 cursor-pointer'
                        }`}
                    >
                      {atiendeLunVie ? <CheckSquare size={15} /> : <Square size={15} />}
                      <span>Lun - Vie</span>
                    </button>

                    {/* Botón 2: Sábado */}
                    <button
                      type="button"
                      disabled={!isEditing}
                      onClick={toggleSabado}
                      className={`flex items-center justify-center space-x-1.5 py-2.5 px-2 rounded-xl border-2 text-xs font-black transition-all ${!isEditing
                          ? atiendeSab
                            ? 'border-orange-500/50 bg-orange-500/40 text-white cursor-not-allowed'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed'
                          : atiendeSab
                            ? 'border-orange-500 bg-orange-500 text-white shadow-sm shadow-orange-500/20 cursor-pointer'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-500 hover:border-neutral-300 cursor-pointer'
                        }`}
                    >
                      {atiendeSab ? <CheckSquare size={15} /> : <Square size={15} />}
                      <span>Sábados</span>
                    </button>

                    {/* Botón 3: Domingo */}
                    <button
                      type="button"
                      disabled={!isEditing}
                      onClick={toggleDomingo}
                      className={`flex items-center justify-center space-x-1.5 py-2.5 px-2 rounded-xl border-2 text-xs font-black transition-all ${!isEditing
                          ? atiendeDom
                            ? 'border-emerald-600/50 bg-emerald-600/40 text-white cursor-not-allowed'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed'
                          : atiendeDom
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 cursor-pointer'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-500 hover:border-neutral-300 cursor-pointer'
                        }`}
                    >
                      {atiendeDom ? <CheckSquare size={15} /> : <Square size={15} />}
                      <span>Domingos</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Resumen en tiempo real con AM / PM */}
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">
                    Texto Oficial de Horario (expuesto al público y boletas)
                  </span>
                  <div className="font-extrabold text-neutral-900 text-xs">
                    {config.horario_atencion || 'Horario no configurado'}
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold bg-blue-600 text-white px-2.5 py-1 rounded-lg shrink-0 ml-2 shadow-sm">
                  {horaApertura12} - {horaCierre12}
                </span>
              </div>
            </div>
          </Card>

          {/* ─── UBICACIÓN Y CONTACTO ────────────────────────────────────────── */}
          <Card title="Ubicación y Contacto" subtitle="Información pública expuesta a clientes y boletas" icon={MapPin}>
            <div className="space-y-5 text-neutral-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Input
                  label="Nombre de la Tienda (Boletas y Facturas)"
                  id="nombre_tienda"
                  placeholder="GIANNA MODA"
                  disabled={!isEditing}
                  value={config.nombre_tienda || ''}
                  icon={(props) => <FileText className="text-[#E31E24]" {...props} />}
                  onChange={(e) => handleConfigChange('nombre_tienda', e.target.value)}
                />
                <Input
                  label="Dirección Física"
                  id="direccion"
                  disabled={!isEditing}
                  value={config.direccion}
                  icon={(props) => <MapPin className="text-[#E31E24]" {...props} />}
                  onChange={(e) => handleConfigChange('direccion', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Input
                  label="Ciudad / Departamento"
                  id="ciudad"
                  placeholder="Ej. Santa Cruz de la Sierra"
                  disabled={!isEditing}
                  value={config.ciudad || ''}
                  icon={(props) => <MapPin className="text-amber-500" {...props} />}
                  onChange={(e) => handleConfigChange('ciudad', e.target.value)}
                />
                <Input
                  label="Teléfono / Celular (Boletas)"
                  id="telefono"
                  disabled={!isEditing}
                  value={config.telefono}
                  icon={(props) => <Phone className="text-emerald-500" {...props} />}
                  onChange={(e) => handleConfigChange('telefono', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Input
                  label="Email de la Empresa"
                  id="email"
                  disabled={!isEditing}
                  value={config.email}
                  icon={(props) => <Mail className="text-sky-500" {...props} />}
                  onChange={(e) => handleConfigChange('email', e.target.value)}
                />
                <Input
                  label="Sitio Web (Boletas y Pie)"
                  id="web"
                  placeholder="americangianna.com"
                  disabled={!isEditing}
                  value={config.web || ''}
                  icon={(props) => <Link2 className="text-rose-500" {...props} />}
                  onChange={(e) => handleConfigChange('web', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Input
                  label="NIT de la Empresa (Opcional)"
                  id="nit"
                  placeholder="Ej. 1028493025 (dejar vacío si no aplica)"
                  disabled={!isEditing}
                  value={config.nit || ''}
                  icon={(props) => <FileText className="text-purple-500" {...props} />}
                  onChange={(e) => handleConfigChange('nit', e.target.value)}
                />
                <Input
                  label="Coordenadas GPS"
                  id="gps"
                  disabled={!isEditing}
                  value={config.coordenadas}
                  icon={(props) => <Navigation className="text-indigo-500" {...props} />}
                  onChange={(e) => handleConfigChange('coordenadas', e.target.value)}
                />
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card title="Enlaces de Redes" subtitle="Perfiles y links de redes sociales boutique" icon={Link2}>
            <div className="space-y-5">
              <Input
                label="Facebook"
                id="facebook"
                disabled={!isEditing}
                value={config.facebook}
                icon={(props) => <FacebookIcon className="text-[#1877F2]" {...props} />}
                onChange={(e) => handleConfigChange('facebook', e.target.value)}
              />
              <Input
                label="Instagram"
                id="instagram"
                disabled={!isEditing}
                value={config.instagram}
                icon={(props) => <InstagramIcon className="text-[#E1306C]" {...props} />}
                onChange={(e) => handleConfigChange('instagram', e.target.value)}
              />
              <Input
                label="TikTok"
                id="tiktok"
                disabled={!isEditing}
                value={config.tiktok}
                icon={(props) => <TikTokIcon className="text-neutral-950" {...props} />}
                onChange={(e) => handleConfigChange('tiktok', e.target.value)}
              />
              <Input
                label="YouTube"
                id="youtube"
                disabled={!isEditing}
                value={config.youtube}
                icon={(props) => <YoutubeIcon className="text-[#FF0000]" {...props} />}
                onChange={(e) => handleConfigChange('youtube', e.target.value)}
              />
            </div>
          </Card>

          {/* Versión del Sistema simple */}
          <div className="mt-3 flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs">
            <span className="text-neutral-500 font-semibold">Versión del Sistema</span>
            <span className="font-bold text-neutral-700 font-mono text-xs bg-white px-2.5 py-0.5 rounded-lg border border-neutral-200 shadow-2xs">
              v1.0
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TiendaTab;

