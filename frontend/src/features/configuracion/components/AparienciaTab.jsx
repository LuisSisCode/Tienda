import React, { useState, useEffect, useRef } from 'react';
import Card from '../../../shared/ui/Card';
import Button from '../../../shared/ui/Button';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';
import { compressImage } from '../../../shared/utils/compressImage';
import {
  Image as ImageIcon,
  Upload,
  Layers,
  Sparkles,
  RefreshCw,
  X,
  HelpCircle,
  Save,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

const normalizarUrlStorage = (url) => {
  if (!url) return '';
  if (url.startsWith('http://localhost/storage/')) {
    return url.replace('http://localhost/storage/', 'http://127.0.0.1:8000/storage/');
  }
  if (url.startsWith('/storage/')) {
    return `http://127.0.0.1:8000${url}`;
  }
  return url;
};

export default function AparienciaTab() {
  const { addToast } = useToast();

  // Estados de Hero Slides
  const [heroSlides, setHeroSlides] = useState([]);
  const [cargandoHero, setCargandoHero] = useState(true);
  const [subiendoHero, setSubiendoHero] = useState({ 1: false, 2: false });
  const [previewsHero, setPreviewsHero] = useState({});

  // Categorías de inventario
  const [categorias, setCategorias] = useState([]);
  const [cargandoDatos, setCargandoDatos] = useState(true);

  // Estados del Sector Fajas (4 Fotos con nombres)
  const [guardandoFajas, setGuardandoFajas] = useState(false);
  const [fajasGuardado, setFajasGuardado] = useState(true);
  const [fajasColeccionId, setFajasColeccionId] = useState(null);
  const [fajasForm, setFajasForm] = useState({
    titulo: 'FAJAS COLOMBIANAS',
    subtitulo: 'Modelá tu figura con estilo, máxima comodidad y compresión perfecta.',
    texto_script: '',
    categoria_slug: 'fajas',
    activo: true,
    fotos: [
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
    ],
  });

  // Estados de Colección Editorial (2 Fotos)
  const [guardandoEditorial, setGuardandoEditorial] = useState(false);
  const [editorialGuardado, setEditorialGuardado] = useState(true);
  const [editorialColeccionId, setEditorialColeccionId] = useState(null);
  const [editorialForm, setEditorialForm] = useState({
    titulo: 'DESCUBRE NUESTRA COLECCIÓN',
    subtitulo: 'Encuentra prendas pensadas para resaltar tu estilo en cada ocasión.',
    texto_script: 'EDICIÓN ESPECIAL',
    categoria_slug: '',
    activo: true,
    fotos: [
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
      { preview: '', file: null, nombre: '', subtitulo: '', eliminar: false },
    ],
  });

  // Referencias de inputs de archivo
  const fileInputHero1 = useRef(null);
  const fileInputHero2 = useRef(null);
  const fileInputsEditorial = [useRef(null), useRef(null)];

  // Cargar datos iniciales
  useEffect(() => {
    cargarTodo();
  }, []);

  const cargarTodo = async () => {
    try {
      setCargandoDatos(true);
      await Promise.allSettled([
        cargarHeroSlides(),
        cargarColeccionesYFajas(),
        cargarCategorias(),
      ]);
    } finally {
      setCargandoDatos(false);
    }
  };

  const cargarHeroSlides = async () => {
    try {
      setCargandoHero(true);
      const res = await api.configuracion.hero.listar();
      const items = res.data?.data || res.data || [];
      setHeroSlides(items);
    } catch (err) {
      console.error('Error al cargar slides de hero:', err);
    } finally {
      setCargandoHero(false);
    }
  };

  const cargarCategorias = async () => {
    try {
      const res = await api.inventario.inventarios.listar({ activo: true });
      const items = res.data?.data || res.data || [];
      setCategorias(items);
    } catch (err) {
      console.error('Error al cargar categorías:', err);
    }
  };

  const cargarColeccionesYFajas = async () => {
    try {
      const res = await api.configuracion.colecciones.listar();
      const items = res.data?.data || res.data || [];

      // 1. Identificar colección de Fajas
      const itemFajas = items.find((c) => {
        const cat = (c.categoria_slug || '').toLowerCase();
        const tit = (c.titulo || '').toLowerCase();
        return cat.includes('faja') || tit.includes('faja');
      });

      if (itemFajas) {
        setFajasColeccionId(itemFajas.id_coleccion);
        const fotosRaw = Array.isArray(itemFajas.fotos) ? itemFajas.fotos : [];
        setFajasForm({
          titulo: itemFajas.titulo || 'FAJAS COLOMBIANAS',
          subtitulo: itemFajas.subtitulo || '',
          texto_script: itemFajas.texto_script || '',
          categoria_slug: itemFajas.categoria_slug || 'fajas',
          activo: itemFajas.activo !== false,
          fotos: [0, 1, 2, 3].map((idx) => {
            const raw = fotosRaw[idx];
            const url = typeof raw === 'string' ? raw : (raw?.url || '');
            const nombre = typeof raw === 'object' && raw?.nombre ? raw.nombre : '';
            const subtitulo = typeof raw === 'object' && raw?.subtitulo ? raw.subtitulo : '';
            return { preview: url, file: null, nombre, subtitulo, eliminar: false };
          }),
        });
      }

      // 2. Identificar colección Editorial (la primera que no sea fajas o primera disponible)
      const itemEditorial = items.find((c) => c !== itemFajas) || items[0];

      if (itemEditorial && itemEditorial !== itemFajas) {
        setEditorialColeccionId(itemEditorial.id_coleccion);
        const fotosRaw = Array.isArray(itemEditorial.fotos) ? itemEditorial.fotos : [];
        setEditorialForm({
          titulo: itemEditorial.titulo || 'DESCUBRE NUESTRA COLECCIÓN',
          subtitulo: itemEditorial.subtitulo || '',
          texto_script: itemEditorial.texto_script || 'EDICIÓN ESPECIAL',
          categoria_slug: itemEditorial.categoria_slug || '',
          activo: itemEditorial.activo !== false,
          fotos: [0, 1].map((idx) => {
            const raw = fotosRaw[idx];
            const url = normalizarUrlStorage(typeof raw === 'string' ? raw : (raw?.url || ''));
            const nombre = typeof raw === 'object' && raw?.nombre ? raw.nombre : '';
            const subtitulo = typeof raw === 'object' && raw?.subtitulo ? raw.subtitulo : '';
            return { preview: url, file: null, nombre, subtitulo, eliminar: false };
          }),
        });
      }
    } catch (err) {
      console.error('Error al cargar colecciones:', err);
    }
  };

  // ─── 1. Manejo de Hero Slides ───────────────────────────────────────────────
  const handleSeleccionarArchivoHero = async (slotNum, e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    try {
      // Comprimir y optimizar a WebP automáticamente antes de subir
      const file = await compressImage(rawFile, {
        maxWidthOrHeight: 1920,
        quality: 0.85,
        fileType: 'image/webp',
      });
      const previewUrl = URL.createObjectURL(file);
      setPreviewsHero((prev) => ({ ...prev, [slotNum]: { file, previewUrl } }));
    } catch {
      const previewUrl = URL.createObjectURL(rawFile);
      setPreviewsHero((prev) => ({ ...prev, [slotNum]: { file: rawFile, previewUrl } }));
    }
  };

  const handleGuardarHeroSlide = async (slotNum) => {
    const slotData = previewsHero[slotNum];
    if (!slotData?.file) return;

    const posicion = slotNum === 1 ? 'izquierda' : 'derecha';
    const slideExistente = heroSlides.find((s) => s.posicion === posicion || s.orden === slotNum);

    const formData = new FormData();
    formData.append('imagen', slotData.file);
    formData.append('posicion', posicion);
    formData.append('orden', slotNum);
    formData.append('activo', 1);

    try {
      setSubiendoHero((prev) => ({ ...prev, [slotNum]: true }));
      if (slideExistente?.id_hero_slide) {
        await api.configuracion.hero.actualizar(slideExistente.id_hero_slide, formData);
      } else {
        await api.configuracion.hero.crear(formData);
      }

      addToast({
        title: 'Imagen guardada',
        message: `La foto ${slotNum === 1 ? 'izquierda' : 'derecha'} del Hero se actualizó correctamente.`,
        type: 'success',
      });

      setPreviewsHero((prev) => {
        const copy = { ...prev };
        delete copy[slotNum];
        return copy;
      });
      try {
        localStorage.removeItem('gianna_hero_slides_cache');
      } catch (_) {}
      await cargarHeroSlides();
    } catch (err) {
      console.error('Error al guardar slide:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.errors?.imagen?.[0];
      addToast({
        title: 'Error',
        message: serverMsg || 'No se pudo guardar la imagen.',
        type: 'error',
      });
    } finally {
      setSubiendoHero((prev) => ({ ...prev, [slotNum]: false }));
    }
  };

  // ─── 2. Manejo de Sector Fajas ──────────────────────────────────────────────

  const handleGuardarSectorFajas = async (e) => {
    e?.preventDefault?.();
    if (!fajasForm.titulo.trim()) {
      addToast({ title: 'Campo requerido', message: 'Ingresa un título para el sector Fajas.', type: 'warning' });
      return;
    }

    const formData = new FormData();
    formData.append('titulo', fajasForm.titulo.trim());
    formData.append('subtitulo', fajasForm.subtitulo.trim());
    formData.append('texto_script', fajasForm.texto_script ? fajasForm.texto_script.trim() : '');
    formData.append('categoria_slug', fajasForm.categoria_slug || 'fajas');
    formData.append('activo', fajasForm.activo ? 1 : 0);

    try {
      setGuardandoFajas(true);
      if (fajasColeccionId) {
        await api.configuracion.colecciones.actualizar(fajasColeccionId, formData);
      } else {
        const res = await api.configuracion.colecciones.crear(formData);
        const nuevoId = res.data?.data?.id_coleccion || res.data?.id_coleccion;
        if (nuevoId) setFajasColeccionId(nuevoId);
      }

      setFajasGuardado(true);
      addToast({
        title: 'Sector Fajas guardado',
        message: 'La configuración de la sección Fajas se actualizó exitosamente.',
        type: 'success',
      });
      await cargarColeccionesYFajas();
    } catch (err) {
      console.error('Error al guardar sector fajas:', err);
      addToast({ title: 'Error', message: 'No se pudieron guardar los cambios de Fajas.', type: 'error' });
    } finally {
      setGuardandoFajas(false);
    }
  };

  // ─── 3. Manejo de Colección Editorial (2 Fotos) ─────────────────────────────
  const handleSeleccionarFotoEditorial = async (idx, e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    try {
      // Comprimir y optimizar a WebP automáticamente antes de subir
      const file = await compressImage(rawFile, {
        maxWidthOrHeight: 1600,
        quality: 0.85,
        fileType: 'image/webp',
      });
      const preview = URL.createObjectURL(file);
      setEditorialGuardado(false);
      setEditorialForm((prev) => {
        const fotos = [...prev.fotos];
        fotos[idx] = { ...fotos[idx], preview, file, eliminar: false };
        return { ...prev, fotos };
      });
    } catch {
      const preview = URL.createObjectURL(rawFile);
      setEditorialGuardado(false);
      setEditorialForm((prev) => {
        const fotos = [...prev.fotos];
        fotos[idx] = { ...fotos[idx], preview, file: rawFile, eliminar: false };
        return { ...prev, fotos };
      });
    }
  };

  const handleQuitarFotoEditorial = (idx) => {
    setEditorialGuardado(false);
    setEditorialForm((prev) => {
      const fotos = [...prev.fotos];
      fotos[idx] = { preview: '', file: null, nombre: '', subtitulo: '', eliminar: true };
      return { ...prev, fotos };
    });
  };

  const handleGuardarColeccionEditorial = async (e) => {
    e?.preventDefault?.();
    if (!editorialForm.titulo.trim()) {
      addToast({ title: 'Campo requerido', message: 'Ingresa un título para la colección.', type: 'warning' });
      return;
    }

    const formData = new FormData();
    formData.append('titulo', editorialForm.titulo.trim());
    formData.append('subtitulo', editorialForm.subtitulo.trim());
    formData.append('texto_script', editorialForm.texto_script.trim() || 'EDICIÓN ESPECIAL');
    formData.append('categoria_slug', editorialForm.categoria_slug || '');
    formData.append('activo', editorialForm.activo ? 1 : 0);

    // Solo 2 fotos para el lookbook editorial
    editorialForm.fotos.forEach((foto, idx) => {
      const slot = idx + 1;
      formData.append(`foto_${slot}_nombre`, foto.nombre || '');
      formData.append(`foto_${slot}_subtitulo`, foto.subtitulo || '');

      if (foto.file) {
        formData.append(`foto_${slot}`, foto.file);
      } else if (foto.eliminar) {
        formData.append(`foto_${slot}_eliminar`, 1);
      } else if (foto.preview && !foto.file) {
        formData.append(`foto_${slot}`, foto.preview);
      }
    });

    // Limpiar slots 3 y 4 en caso de haber existido
    formData.append('foto_3_eliminar', 1);
    formData.append('foto_4_eliminar', 1);

    try {
      setGuardandoEditorial(true);
      if (editorialColeccionId) {
        await api.configuracion.colecciones.actualizar(editorialColeccionId, formData);
      } else {
        const res = await api.configuracion.colecciones.crear(formData);
        const nuevoId = res.data?.data?.id_coleccion || res.data?.id_coleccion;
        if (nuevoId) setEditorialColeccionId(nuevoId);
      }

      setEditorialGuardado(true);
      addToast({
        title: 'Colección guardada',
        message: 'El bloque editorial de 2 fotos se actualizó exitosamente.',
        type: 'success',
      });
      await cargarColeccionesYFajas();
    } catch (err) {
      console.error('Error al guardar colección editorial:', err);
      addToast({ title: 'Error', message: 'No se pudo guardar la colección.', type: 'error' });
    } finally {
      setGuardandoEditorial(false);
    }
  };

  const slideIzquierda = heroSlides.find((s) => s.posicion === 'izquierda' || s.orden === 1);
  const slideDerecha = heroSlides.find((s) => s.posicion === 'derecha' || s.orden === 2);

  if (cargandoDatos) {
    return (
      <div className="py-16 text-center text-xs text-neutral-400">
        <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-neutral-500" />
        Cargando configuración de apariencia...
      </div>
    );
  }

  return (
    <div className="space-y-8 font-sans pb-10">
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 1. SECCIÓN: BANNER PRINCIPAL (HERO DE LA TIENDA)                       */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Card className="p-6 border border-neutral-200/80 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-neutral-100 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-neutral-900 text-white rounded-md">
                <ImageIcon size={18} />
              </span>
              <h3 className="text-base font-bold text-neutral-900">1. Banner Principal (Hero)</h3>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Las 2 fotos principales que reciben a los clientes al entrar a la tienda.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-neutral-500 bg-neutral-50 px-3 py-1.5 rounded-lg border border-neutral-200/70">
            <HelpCircle size={14} className="text-neutral-400" />
            <span>Recomendado: fotos verticales en alta definición (1200×1500px aprox).</span>
          </div>
        </div>

        {/* Grid de 2 Slots para Hero */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          {/* Ranura 1: Imagen Izquierda */}
          <div className="flex flex-col bg-neutral-50/70 rounded-xl p-4 border border-neutral-200/80">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                Foto Izquierda (Lado 1)
              </span>
              {slideIzquierda?.activo && (
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Activo en Tienda
                </span>
              )}
            </div>

            <div className="relative aspect-[3/4] w-full bg-neutral-900 rounded-lg overflow-hidden border border-neutral-300 shadow-inner flex items-center justify-center">
              <img
                src={previewsHero[1]?.previewUrl || normalizarUrlStorage(slideIzquierda?.imagen) || '/assets/hero/hero-izquierda.jpg'}
                alt="Hero Izquierda"
                className="w-full h-full object-cover object-top"
              />
              {previewsHero[1] && (
                <span className="absolute top-2 right-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
                  Vista Previa (Sin Guardar)
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <input
                ref={fileInputHero1}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/jfif,image/bmp"
                className="hidden"
                onChange={(e) => handleSeleccionarArchivoHero(1, e)}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputHero1.current?.click()}
                className="flex-1 text-xs"
              >
                <Upload size={14} className="mr-1.5" />
                {previewsHero[1] ? 'Elegir otra imagen' : 'Cambiar imagen'}
              </Button>

              {previewsHero[1] && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={subiendoHero[1]}
                  onClick={() => handleGuardarHeroSlide(1)}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs px-4"
                >
                  {subiendoHero[1] ? <RefreshCw size={14} className="animate-spin mr-1" /> : null}
                  Guardar
                </Button>
              )}
            </div>
          </div>

          {/* Ranura 2: Imagen Derecha */}
          <div className="flex flex-col bg-neutral-50/70 rounded-xl p-4 border border-neutral-200/80">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                Foto Derecha (Lado 2)
              </span>
              {slideDerecha?.activo && (
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Activo en Tienda
                </span>
              )}
            </div>

            <div className="relative aspect-[3/4] w-full bg-neutral-900 rounded-lg overflow-hidden border border-neutral-300 shadow-inner flex items-center justify-center">
              <img
                src={previewsHero[2]?.previewUrl || normalizarUrlStorage(slideDerecha?.imagen) || '/assets/hero/hero-derecha.jpg'}
                alt="Hero Derecha"
                className="w-full h-full object-cover object-top"
              />
              {previewsHero[2] && (
                <span className="absolute top-2 right-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
                  Vista Previa (Sin Guardar)
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <input
                ref={fileInputHero2}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/jfif,image/bmp"
                className="hidden"
                onChange={(e) => handleSeleccionarArchivoHero(2, e)}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputHero2.current?.click()}
                className="flex-1 text-xs"
              >
                <Upload size={14} className="mr-1.5" />
                {previewsHero[2] ? 'Elegir otra imagen' : 'Cambiar imagen'}
              </Button>

              {previewsHero[2] && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={subiendoHero[2]}
                  onClick={() => handleGuardarHeroSlide(2)}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs px-4"
                >
                  {subiendoHero[2] ? <RefreshCw size={14} className="animate-spin mr-1" /> : null}
                  Guardar
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 2. SECCIÓN: SECTOR FAJAS (4 PRENDAS DESTACADAS CON NOMBRES REALES)     */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Card className="p-6 border border-neutral-200/80 shadow-2xs">
        <form onSubmit={handleGuardarSectorFajas} className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-neutral-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-amber-600 text-white rounded-md">
                  <Sparkles size={18} />
                </span>
                <h3 className="text-base font-bold text-neutral-900">2. Sector Fajas (4 Prendas Destacadas)</h3>
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Personaliza las 4 fajas destacadas de la página de inicio, asignándole a cada una su foto y nombre real.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 bg-neutral-50 px-3 py-1.5 rounded-lg border border-neutral-200">
                <input
                  type="checkbox"
                  checked={fajasForm.activo}
                  onChange={(e) => setFajasForm({ ...fajasForm, activo: e.target.checked })}
                  className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-800"
                />
                <span>{fajasForm.activo ? 'Sección Visible' : 'Sección Oculta'}</span>
              </label>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={guardandoFajas}
                className={`text-xs px-4 transition-all duration-200 ${fajasGuardado && !guardandoFajas
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                  }`}
              >
                {guardandoFajas ? (
                  <RefreshCw size={14} className="animate-spin mr-1.5" />
                ) : fajasGuardado ? (
                  <CheckCircle2 size={14} className="mr-1.5 text-white" />
                ) : (
                  <Save size={14} className="mr-1.5" />
                )}
                {fajasGuardado && !guardandoFajas ? 'Guardado' : 'Guardar Fajas'}
              </Button>
            </div>
          </div>

          {/* Textos Principales del Sector Fajas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1">
                Título del Sector <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={fajasForm.titulo}
                onChange={(e) => {
                  setFajasGuardado(false);
                  setFajasForm({ ...fajasForm, titulo: e.target.value });
                }}
                placeholder="Ej. FAJAS COLOMBIANAS"
                className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1">Subtítulo Descriptivo</label>
              <input
                type="text"
                value={fajasForm.subtitulo}
                onChange={(e) => {
                  setFajasGuardado(false);
                  setFajasForm({ ...fajasForm, subtitulo: e.target.value });
                }}
                placeholder="Ej. Modelá tu figura con estilo y máxima comodidad"
                className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg bg-amber-50/70 p-4 border border-amber-200/60 text-xs text-amber-900 flex items-start gap-2.5">
            <Sparkles size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-950">Sincronización Automática con el Inventario</p>
              <p className="mt-0.5 text-amber-800">
                Las fajas se muestran automáticamente en la tienda pública obteniendo las fotos, nombres y precios reales directamente de las prendas registradas en <strong>Inventario / Productos</strong> pertenecientes a la categoría de Fajas.
              </p>
            </div>
          </div>
        </form>
      </Card>


          {/* ═══════════════════════════════════════════════════════════════════════ */}
          {/* 3. SECCIÓN: COLECCIÓN EDITORIAL (LOOKBOOK DE 2 FOTOS)                   */}
          {/* ═══════════════════════════════════════════════════════════════════════ */}
          <Card className="p-6 border border-neutral-200/80 shadow-2xs">
            <form onSubmit={handleGuardarColeccionEditorial} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-neutral-100 gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-neutral-900 text-white rounded-md">
                      <Layers size={18} />
                    </span>
                    <h3 className="text-base font-bold text-neutral-900">3. Colección Editorial (Lookbook 2 Fotos)</h3>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Configura el bloque editorial con el texto a la izquierda y el collage de 2 fotos a la derecha.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 bg-neutral-50 px-3 py-1.5 rounded-lg border border-neutral-200">
                    <input
                      type="checkbox"
                      checked={editorialForm.activo}
                      onChange={(e) => setEditorialForm({ ...editorialForm, activo: e.target.checked })}
                      className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-800"
                    />
                    <span>{editorialForm.activo ? 'Sección Visible' : 'Sección Oculta'}</span>
                  </label>

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={guardandoEditorial}
                    className={`text-xs px-4 transition-all duration-200 ${editorialGuardado && !guardandoEditorial
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                      }`}
                  >
                    {guardandoEditorial ? (
                      <RefreshCw size={14} className="animate-spin mr-1.5" />
                    ) : editorialGuardado ? (
                      <CheckCircle2 size={14} className="mr-1.5 text-white" />
                    ) : (
                      <Save size={14} className="mr-1.5" />
                    )}
                    {editorialGuardado && !guardandoEditorial ? 'Guardado' : 'Guardar Colección'}
                  </Button>
                </div>
              </div>

              {/* Textos de la Colección Editorial */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Etiqueta Superior (Badge)
                  </label>
                  <input
                    type="text"
                    value={editorialForm.texto_script}
                    onChange={(e) => {
                      setEditorialGuardado(false);
                      setEditorialForm({ ...editorialForm, texto_script: e.target.value });
                    }}
                    placeholder="Ej. EDICIÓN ESPECIAL"
                    className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Título Principal <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editorialForm.titulo}
                    onChange={(e) => {
                      setEditorialGuardado(false);
                      setEditorialForm({ ...editorialForm, titulo: e.target.value });
                    }}
                    placeholder="Ej. DESCUBRE NUESTRA COLECCIÓN"
                    className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Categoría a Vincular (Botón "Ver Colección")
                  </label>
                  <select
                    value={editorialForm.categoria_slug}
                    onChange={(e) => {
                      setEditorialGuardado(false);
                      setEditorialForm({ ...editorialForm, categoria_slug: e.target.value });
                    }}
                    className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none bg-white"
                  >
                    <option value="">Todas las prendas (General)</option>
                    {categorias.map((cat) => (
                      <option key={cat.id || cat.slug} value={cat.slug || cat.nombre?.toLowerCase()}>
                        {cat.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Párrafo Descriptivo</label>
                <input
                  type="text"
                  value={editorialForm.subtitulo}
                  onChange={(e) => {
                    setEditorialGuardado(false);
                    setEditorialForm({ ...editorialForm, subtitulo: e.target.value });
                  }}
                  placeholder="Ej. Encuentra prendas pensadas para resaltar tu estilo en cada ocasión."
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:ring-1 focus:ring-neutral-800 focus:outline-none"
                />
              </div>

              {/* 2 Fotos Editoriales */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="block text-xs font-bold text-neutral-800">
                    Las 2 Fotos del Lookbook Editorial
                  </label>
                  <span className="text-[11px] text-neutral-500">
                    Foto 1: Principal grande (proporción 3:4) • Foto 2: Secundaria (proporción 4:5)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Foto 1: Principal */}
                  <div className="flex flex-col bg-neutral-50/80 rounded-xl p-4 border border-neutral-200 shadow-2xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-neutral-800">1. Foto Principal (Grande 3:4)</span>
                      <span className="text-[10px] bg-neutral-200 text-neutral-800 font-semibold px-2 py-0.5 rounded">
                        Lado Izquierdo
                      </span>
                    </div>

                    <div className="relative aspect-[3/4] w-full bg-neutral-100 rounded-lg overflow-hidden border border-neutral-300 flex items-center justify-center mb-3 shadow-inner">
                      {editorialForm.fotos[0]?.preview ? (
                        <>
                          <img src={editorialForm.fotos[0].preview} alt="Foto Principal" className="w-full h-full object-cover object-top" />
                          <button
                            type="button"
                            onClick={() => handleQuitarFotoEditorial(0)}
                            className="absolute top-2 right-2 p-1.5 bg-red-600/90 hover:bg-red-700 text-white rounded-full shadow"
                            title="Quitar foto"
                          >
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center text-neutral-400 p-4 text-center">
                          <ImageIcon size={32} className="mb-1 text-neutral-300" />
                          <span className="text-xs font-medium">Sin foto cargada</span>
                          <span className="text-[10px] text-neutral-400 mt-0.5">Se usará prenda del catálogo</span>
                        </div>
                      )}
                    </div>

                    <input
                      ref={fileInputsEditorial[0]}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleSeleccionarFotoEditorial(0, e)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputsEditorial[0].current?.click()}
                      className="text-xs py-1.5 w-full"
                    >
                      <Upload size={13} className="mr-1.5" />
                      {editorialForm.fotos[0]?.preview ? 'Cambiar imagen' : 'Subir imagen'}
                    </Button>
                  </div>

                  {/* Foto 2: Secundaria */}
                  <div className="flex flex-col bg-neutral-50/80 rounded-xl p-4 border border-neutral-200 shadow-2xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-neutral-800">2. Foto Secundaria (4:5)</span>
                      <span className="text-[10px] bg-neutral-200 text-neutral-800 font-semibold px-2 py-0.5 rounded">
                        Lado Derecho
                      </span>
                    </div>

                    <div className="relative aspect-[4/5] w-full bg-neutral-100 rounded-lg overflow-hidden border border-neutral-300 flex items-center justify-center mb-3 shadow-inner">
                      {editorialForm.fotos[1]?.preview ? (
                        <>
                          <img src={editorialForm.fotos[1].preview} alt="Foto Secundaria" className="w-full h-full object-cover object-top" />
                          <button
                            type="button"
                            onClick={() => handleQuitarFotoEditorial(1)}
                            className="absolute top-2 right-2 p-1.5 bg-red-600/90 hover:bg-red-700 text-white rounded-full shadow"
                            title="Quitar foto"
                          >
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center text-neutral-400 p-4 text-center">
                          <ImageIcon size={32} className="mb-1 text-neutral-300" />
                          <span className="text-xs font-medium">Sin foto cargada</span>
                          <span className="text-[10px] text-neutral-400 mt-0.5">Se usará prenda del catálogo</span>
                        </div>
                      )}
                    </div>

                    <input
                      ref={fileInputsEditorial[1]}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleSeleccionarFotoEditorial(1, e)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputsEditorial[1].current?.click()}
                      className="text-xs py-1.5 w-full"
                    >
                      <Upload size={13} className="mr-1.5" />
                      {editorialForm.fotos[1]?.preview ? 'Cambiar imagen' : 'Subir imagen'}
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          </Card>
        </div>
        );
}
