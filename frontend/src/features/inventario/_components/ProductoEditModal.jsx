import React, { useState, useRef, useMemo, useEffect } from 'react';
import Webcam from 'react-webcam';
import { 
  X, Upload, CheckCircle2, Loader2, Camera, Trash2, Eye, RefreshCw, 
  FolderOpen, RotateCcw, Check, SwitchCamera, Palette, Layers, Minus, 
  Search, Edit3, Barcode, Lock, Plus
} from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import Button from '../../../shared/ui/Button';
import BrandCombobox from './BrandCombobox';
import BarcodePreview from './BarcodePreview';
import api from '../../../services/http/api';
import { compressImage } from '../../../shared/utils/compressImage';
import { useAuth } from '../../../context/AuthContext';

/**
 * Paleta de tonos recomendados y de tendencia para alta costura, novias y moda
 */
const PRESET_COLOR_SWATCHES = [
  { nombre: 'Palo de Rosa', hex: '#E8A598' },
  { nombre: 'Terracota', hex: '#C85A32' },
  { nombre: 'Rojo Borgoña', hex: '#800020' },
  { nombre: 'Vino Tinto', hex: '#5E1914' },
  { nombre: 'Rojo Pasión', hex: '#E31E24' },
  { nombre: 'Coral Vivo', hex: '#FF6F61' },
  { nombre: 'Verde Esmeralda', hex: '#046307' },
  { nombre: 'Verde Salvia', hex: '#9CAF88' },
  { nombre: 'Verde Olivo', hex: '#556B2F' },
  { nombre: 'Verde Menta', hex: '#98FF98' },
  { nombre: 'Azul Marino', hex: '#0B1D3A' },
  { nombre: 'Azul Rey', hex: '#1C39BB' },
  { nombre: 'Azul Petróleo', hex: '#005F73' },
  { nombre: 'Celeste Cielo', hex: '#87CEEB' },
  { nombre: 'Champaña', hex: '#F7E7CE' },
  { nombre: 'Oro Rosa', hex: '#B76E79' },
  { nombre: 'Dorado Glam', hex: '#D4AF37' },
  { nombre: 'Plata Brillante', hex: '#C0C0C0' },
  { nombre: 'Lavanda Pastel', hex: '#E6E6FA' },
  { nombre: 'Lila Orquídea', hex: '#DA70D6' },
  { nombre: 'Mostaza Cálido', hex: '#E1AD01' },
  { nombre: 'Beige Arena', hex: '#F5F5DC' },
  { nombre: 'Marfil / Hueso', hex: '#FDFBF7' },
  { nombre: 'Blanco Puro', hex: '#FFFFFF' },
  { nombre: 'Negro Azabache', hex: '#111111' },
];

/**
 * Catálogo extendido para detección y autodenominación inteligente de colores
 */
const EXTENDED_COLOR_NAMES = [
  ...PRESET_COLOR_SWATCHES,
  { nombre: 'Rosa Pastel', hex: '#FFD1DC' },
  { nombre: 'Rosa Bebé', hex: '#F4C2C2' },
  { nombre: 'Fucsia', hex: '#FF007F' },
  { nombre: 'Magenta', hex: '#FF00FF' },
  { nombre: 'Rojo Carmesí', hex: '#DC143C' },
  { nombre: 'Salmón', hex: '#FA8072' },
  { nombre: 'Naranja Quemado', hex: '#CC5500' },
  { nombre: 'Naranja Durazno', hex: '#FFCBA4' },
  { nombre: 'Verde Pino', hex: '#01796F' },
  { nombre: 'Verde Jade', hex: '#00A86B' },
  { nombre: 'Verde Militar', hex: '#4B5320' },
  { nombre: 'Azul Acero', hex: '#4682B4' },
  { nombre: 'Turquesa', hex: '#40E0D0' },
  { nombre: 'Gris Perla', hex: '#E5E5E5' },
  { nombre: 'Gris Carbón', hex: '#36454F' },
  { nombre: 'Morado Obispo', hex: '#4B0082' },
  { nombre: 'Violeta', hex: '#8A2BE2' },
  { nombre: 'Amarillo Pastel', hex: '#FDFD96' },
  { nombre: 'Crema', hex: '#FFFDD0' },
  { nombre: 'Café Chocolate', hex: '#3D1C02' },
  { nombre: 'Marrón Caramelo', hex: '#AF6E4D' },
  { nombre: 'Cobre', hex: '#B87333' },
];

/**
 * Identifica el nombre de color más cercano según la distancia perceptiva RGB
 */
const getColorNameFromHex = (hex) => {
  if (!hex || typeof hex !== 'string') return '';
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (clean.length !== 6) return '';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return '';

  let closestName = '';
  let minDistance = Infinity;

  EXTENDED_COLOR_NAMES.forEach(c => {
    const cr = parseInt(c.hex.substring(1, 3), 16);
    const cg = parseInt(c.hex.substring(3, 5), 16);
    const cb = parseInt(c.hex.substring(5, 7), 16);
    const dist = Math.sqrt(
      0.30 * Math.pow(r - cr, 2) +
      0.59 * Math.pow(g - cg, 2) +
      0.11 * Math.pow(b - cb, 2)
    );
    if (dist < minDistance) {
      minDistance = dist;
      closestName = c.nombre;
    }
  });

  return closestName;
};

/**
 * Calcula si el texto sobre el fondo de color debe ser blanco o negro para contraste óptimo
 */
const getContrastTextColor = (hex) => {
  if (!hex || typeof hex !== 'string') return '#ffffff';
  let cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(c => c + c).join('');
  }
  if (cleanHex.length !== 6) return '#ffffff';
  const r = parseInt(cleanHex.substr(0, 2), 16);
  const g = parseInt(cleanHex.substr(2, 2), 16);
  const b = parseInt(cleanHex.substr(4, 2), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 140 ? '#171717' : '#ffffff';
};

const getColorFamily = (nombre) => {
  const n = (nombre || '').toLowerCase();
  if (n.includes('negro') || n.includes('blanco') || n.includes('hueso') || n.includes('marfil') || n.includes('beige') || n.includes('nude') || n.includes('arena') || n.includes('camel') || n.includes('café') || n.includes('marrón') || n.includes('chocolate') || n.includes('gris') || n.includes('plomo')) {
    return 'Neutros / Básicos';
  }
  if (n.includes('rojo') || n.includes('vino') || n.includes('burdeos') || n.includes('guindo') || n.includes('caramelo') || n.includes('rosa') || n.includes('fucsia') || n.includes('magenta') || n.includes('coral') || n.includes('salmón')) {
    return 'Rojos y Rosados';
  }
  if (n.includes('azul') || n.includes('celeste') || n.includes('turquesa') || n.includes('denim')) {
    return 'Azules y Celestes';
  }
  if (n.includes('verde') || n.includes('oliva') || n.includes('menta') || n.includes('militar') || n.includes('botella') || n.includes('limón') || n.includes('jade')) {
    return 'Verdes';
  }
  if (n.includes('amarillo') || n.includes('mostaza') || n.includes('naranja') || n.includes('dorado') || n.includes('bronce')) {
    return 'Amarillos y Naranjas';
  }
  if (n.includes('lila') || n.includes('violeta') || n.includes('morado') || n.includes('púrpura') || n.includes('uva') || n.includes('lavanda')) {
    return 'Lilas y Morados';
  }
  return 'Metálicos y Especiales';
};

/**
 * Componente Tarjeta Individual de Fotografía (Soporta archivo nuevo File o URL existente de BD)
 */
const EditPhotoCardSlot = ({
  slot,
  compressing,
  onClickCard,
  setPreviewModalUrl,
  onFileDrop,
  canEdit = true,
}) => {
  const { key, label, isPrincipal, file, existingUrl, onRemove } = slot;
  const [localPreviewUrl, setLocalPreviewUrl] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    if (!file) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const activeSrc = localPreviewUrl || existingUrl;

  const handleDragOver = (e) => {
    if (!canEdit) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    if (!canEdit) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      onFileDrop(droppedFile, key);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative rounded-2xl transition-all duration-200 group overflow-hidden ${
        isDragOver
          ? 'border-2 border-dashed border-[#E31E24] bg-red-50/50 scale-[1.02]'
          : activeSrc
          ? 'border-0 bg-neutral-950 shadow-sm'
          : 'border-2 border-dashed border-neutral-200 bg-white hover:border-[#E31E24] hover:shadow-sm'
      }`}
    >
      {activeSrc ? (
        <div className="relative aspect-[16/11] w-full flex items-center justify-center bg-neutral-950 rounded-2xl overflow-hidden border-0 group cursor-pointer">
          <img
            src={activeSrc}
            alt={label}
            onClick={() => setPreviewModalUrl(activeSrc)}
            className="w-full h-full object-contain rounded-2xl"
          />

          {/* Badge Indicador de Origen */}
          <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-sm z-10 ${
            file ? 'bg-emerald-600 text-white' : 'bg-neutral-900/80 backdrop-blur-xs text-white'
          }`}>
            {file ? 'Nueva WebP' : 'Actual'}
          </span>

          {/* Iconos de Acción en Hover */}
          <div className="absolute inset-0 bg-neutral-950/60 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-all duration-200 flex items-center justify-center space-x-2.5 z-20">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setPreviewModalUrl(activeSrc); }}
              className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white text-neutral-800 border border-white/40 flex items-center justify-center shadow-md transition-transform hover:scale-110 cursor-pointer"
              title="Ver foto ampliada"
            >
              <Eye size={15} />
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onClickCard(key, label); }}
                className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md shadow-blue-600/30 transition-transform hover:scale-110 cursor-pointer"
                title="Cambiar fotografía"
              >
                <RotateCcw size={15} />
              </button>
            )}

            {canEdit && !isPrincipal && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-md shadow-rose-600/30 transition-transform hover:scale-110 cursor-pointer"
                title="Quitar foto"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onClick={() => { if (canEdit) onClickCard(key, label); }}
          className={`aspect-[16/11] w-full p-3 flex flex-col items-center justify-center text-center transition-all relative select-none rounded-2xl ${
            !canEdit ? 'cursor-not-allowed bg-neutral-100/60' : 'cursor-pointer'
          }`}
        >
          {isDragOver ? (
            <div className="flex flex-col items-center justify-center space-y-1 text-[#E31E24] animate-pulse">
              <Upload size={28} />
              <span className="text-xs font-black uppercase tracking-wider">Soltar fotografía</span>
            </div>
          ) : compressing ? (
            <div className="flex flex-col items-center justify-center space-y-1.5 text-[#E31E24]">
              <Loader2 size={24} className="animate-spin" />
              <span className="text-[11px] font-extrabold">Comprimiendo WebP...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-1.5">
              <div className="relative mb-0.5">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-2xs ${
                  isPrincipal
                    ? 'bg-red-50 text-[#E31E24] border border-red-200/60'
                    : 'bg-neutral-100/80 text-neutral-500 group-hover:bg-neutral-200/70 border border-neutral-200/60'
                }`}>
                  <Camera size={20} />
                </div>
                {canEdit && (
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#E31E24] text-white flex items-center justify-center text-[10px] font-black shadow-xs">
                    +
                  </div>
                )}
              </div>

              <span className="text-xs font-black text-neutral-800 uppercase tracking-wide">
                {label}
              </span>

              <span className="text-[10px] font-semibold text-neutral-400 group-hover:text-neutral-600 transition-colors">
                {isPrincipal ? 'Principal (Obligatoria)' : 'Agregar fotografía'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * ProductoEditModal Component
 * Reutiliza y replica el diseño, layout unificado y experiencia fluida de creación (ProductoFormModal)
 * adaptado para la edición de productos existentes con gestión completa de tallas, colores y fotos.
 */
const ProductoEditModal = ({
  isOpen,
  onClose,
  onSubmit = null,
  editForm = {},
  setEditForm = null,
  editingProduct,
  existingPhotos = {},
  categories = [],
  subcategories = [],
  brands = [],
  handleOpenCreateBrandModal,
  sizeCatalog = [],
  colorCatalog = [],
  groupedSizes = {},
  onColorCreated = null,
  onProductUpdated = null,
  canEditAdvanced = true,
  hasInventory = false,
  isSubmitting = false,
}) => {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_admin);

  // Helper unificado para normalizar claves de variantes en todo el componente
  const makeComboKey = (talla, color) => {
    const t = String(talla || 'Única').trim().toLowerCase();
    const c = String(color || 'Color Único').trim().toLowerCase();
    return `${t}_${c}`;
  };

  // Estado local del formulario unificado
  const [formData, setFormData] = useState({
    nombre_p: '',
    descripcion: '',
    id_categoria: '',
    codigo_barras: '',
    tipo_manejo: 'stock',
    id_marca: '',
    permite_alquiler: false,
    precio_compra: '',
    precio_venta_base: '',
    precio_alquiler_base: '',
    stock_minimo: 2,
    activo: true,
  });

  // Fotografías
  const [fotoFrente, setFotoFrente] = useState(null);
  const [fotoAtras, setFotoAtras] = useState(null);
  const [fotoCostado, setFotoCostado] = useState(null);
  const [fotoDetalle, setFotoDetalle] = useState(null);
  const [currentExistingPhotos, setCurrentExistingPhotos] = useState({});
  const [deletedPhotoSlots, setDeletedPhotoSlots] = useState({});

  // Gestión de Colores, Tallas y Stock
  const [selectedColores, setSelectedColores] = useState([]);
  const [colorTallasMap, setColorTallasMap] = useState({});
  const [comboStock, setComboStock] = useState({});
  const [activeSizeTypePerColor, setActiveSizeTypePerColor] = useState({});
  const [busquedaColor, setBusquedaColor] = useState('');
  const [selectedColorFamily, setSelectedColorFamily] = useState('Todos');
  const [bulkStockQty, setBulkStockQty] = useState('1');

  // Mapeo interno de variantes originales del backend para sincronización
  const [originalVariantesMap, setOriginalVariantesMap] = useState({});
  const [originalPiezasMap, setOriginalPiezasMap] = useState({});

  // Estados de interfaz y creación inline
  const [loadingInternal, setLoadingInternal] = useState(false);
  const [compressing, setCompressing] = useState({
    foto_frente: false,
    foto_atras: false,
    foto_costado: false,
    foto_detalle: false,
  });
  const [previewModalUrl, setPreviewModalUrl] = useState(null);
  const [selectedUploadMode, setSelectedUploadMode] = useState('galeria');

  // Modal para nuevo color
  const [extraColors, setExtraColors] = useState([]);
  const [showCreateColorModal, setShowCreateColorModal] = useState(false);
  const [isSamplingColor, setIsSamplingColor] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#E31E24');
  const [savingNewColor, setSavingNewColor] = useState(false);
  const [colorError, setColorError] = useState(null);

  // Cámara
  const fileInputRef = useRef(null);
  const cameraMobileInputRef = useRef(null);
  const webcamRef = useRef(null);
  const lastLoadedProductIdRef = useRef(null);
  const [activeSlotTargetKey, setActiveSlotTargetKey] = useState(null);
  const [fastCameraModal, setFastCameraModal] = useState(false);
  const [fastSlotIndex, setFastSlotIndex] = useState(0);
  const [capturedSnapshot, setCapturedSnapshot] = useState(null);
  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = useState(null);
  const [facingMode, setFacingMode] = useState('environment');

  // Categorías principales, subcategorías y catálogos globales
  const [mainCategoriesList, setMainCategoriesList] = useState(categories || []);
  const [subCategoriesList, setSubCategoriesList] = useState(subcategories || []);
  const [fetchedColores, setFetchedColores] = useState([]);
  const [fetchedTallas, setFetchedTallas] = useState([]);
  const [userSelectedMainCatId, setUserSelectedMainCatId] = useState(null);

  useEffect(() => {
    if (categories && categories.length > 0) setMainCategoriesList(categories);
  }, [categories]);

  useEffect(() => {
    if (subcategories && subcategories.length > 0) setSubCategoriesList(subcategories);
  }, [subcategories]);

  // Cargar inventarios, subcategorías, colores y tallas globales al abrir el modal
  useEffect(() => {
    if (!isOpen) return;
    Promise.all([
      api.inventario.inventarios.listar({ activo: 'all' }),
      api.inventario.categorias.listar({ per_page: 500, activo: 'all' }),
      api.inventario.colores.listar(),
      api.inventario.tallas.listar()
    ])
      .then(([resMain, resSubs, resColors, resSizes]) => {
        const mainList = resMain.data?.data || resMain.data || [];
        const subsList = resSubs.data?.data || resSubs.data || [];
        const colorsList = resColors.data?.data || resColors.data || [];
        const sizesList = resSizes.data?.data || resSizes.data || [];

        if (mainList.length > 0) setMainCategoriesList(mainList);
        if (subsList.length > 0) setSubCategoriesList(subsList);
        if (colorsList.length > 0) setFetchedColores(colorsList);
        if (sizesList.length > 0) setFetchedTallas(sizesList);
      })
      .catch(() => {});
  }, [isOpen]);

  // Helper para extraer fotos existentes de un producto
  const extractPhotosMap = (p) => {
    const map = { foto_frente: null, foto_atras: null, foto_costado: null, foto_detalle: null };
    if (Array.isArray(p?.fotos) && p.fotos.length > 0) {
      p.fotos.forEach(f => {
        const tipo = f.tipo_foto?.toLowerCase();
        if (tipo === 'frente' || f.es_principal) map.foto_frente = f.url;
        else if (tipo === 'atras' || tipo === 'posterior') map.foto_atras = f.url;
        else if (tipo === 'costado' || tipo === 'lateral') map.foto_costado = f.url;
        else if (tipo === 'detalle') map.foto_detalle = f.url;
      });
    } else if (p?.foto || p?.foto_principal) {
      map.foto_frente = p.foto || p.foto_principal;
    }
    return map;
  };

  // Inicializar estado completo del producto al abrir el modal
  useEffect(() => {
    if (!isOpen || !editingProduct) {
      lastLoadedProductIdRef.current = null;
      return;
    }

    const currentProductId = editingProduct.id || editingProduct.id_producto;
    // Si este mismo producto ya fue inicializado durante la sesión abierta del modal,
    // NO sobreescribir el estado para no revertir lo que el usuario esté escribiendo.
    if (lastLoadedProductIdRef.current === currentProductId) {
      return;
    }
    lastLoadedProductIdRef.current = currentProductId;

    const p = editingProduct;

    // Extraer el id de subcategoría del producto
    const subCatId = String(
      p.id_categoria ||
      p.categoria?.id ||
      p.categoria?.id_categoria ||
      editForm?.id_categoria ||
      ''
    );

    // 1. Datos Generales
    setFormData({
      nombre_p: p.nombre || p.nombre_p || editForm?.nombre_p || '',
      descripcion: p.descripcion || editForm?.descripcion || '',
      id_categoria: subCatId,
      codigo_barras: p.codigo_barras || p.sku || editForm?.codigo_barras || '',
      tipo_manejo: p.tipo_manejo || editForm?.tipo_manejo || 'stock',
      id_marca: p.id_marca || p.marca?.id || editForm?.id_marca || '',
      permite_alquiler: Boolean(p.permite_alquiler ?? editForm?.permite_alquiler),
      precio_compra: isAdmin && p.precio_compra !== null && p.precio_compra !== undefined ? String(p.precio_compra) : (isAdmin ? (editForm?.precio_compra || '') : ''),
      precio_venta_base: p.precio_venta_base || p.precio_venta || editForm?.precio_venta_base || '',
      precio_alquiler_base: p.precio_alquiler_base || editForm?.precio_alquiler_base || '',
      stock_minimo: p.stock_minimo !== undefined && p.stock_minimo !== null ? p.stock_minimo : 2,
      activo: p.estado === 'activo' || p.activo === true,
    });

    // 2. Fotos
    setFotoFrente(null);
    setFotoAtras(null);
    setFotoCostado(null);
    setFotoDetalle(null);
    setDeletedPhotoSlots({});
    setCurrentExistingPhotos({
      ...extractPhotosMap(p),
      ...(existingPhotos || {})
    });

    // 3. Variantes de Stock y Piezas Únicas
    const coloresSet = new Set();
    const tallasMap = {};
    const stockMap = {};
    const origVarMap = {};
    const origPieceMap = {};

    const variantesList = (p.variantes || []).filter(v => v.activo !== false && v.activo !== 0);
    if (Array.isArray(variantesList) && variantesList.length > 0) {
      variantesList.forEach(v => {
        const colorName = v.color_nombre || v.color?.nombre || v.color || 'Color Único';
        const tallaVal = v.talla || v.tallaRelacion?.valor || 'Única';
        const comboKey = makeComboKey(tallaVal, colorName);

        coloresSet.add(colorName);
        if (!tallasMap[colorName]) tallasMap[colorName] = [];
        if (!tallasMap[colorName].includes(tallaVal)) {
          tallasMap[colorName].push(tallaVal);
        }

        const stockVal = v.stock_actual !== undefined ? v.stock_actual : (v.stock !== undefined ? v.stock : 1);
        stockMap[comboKey] = String(stockVal);
        origVarMap[comboKey] = v;
      });
    }

    const piezasList = p.piezas_unicas || p.piezas || [];
    if (Array.isArray(piezasList) && piezasList.length > 0) {
      piezasList.forEach(pz => {
        const colorName = pz.color_nombre || pz.color?.nombre || pz.color || 'Color Único';
        const tallaVal = pz.talla || pz.tallaRelacion?.valor || 'Única';
        const comboKey = makeComboKey(tallaVal, colorName);

        coloresSet.add(colorName);
        if (!tallasMap[colorName]) tallasMap[colorName] = [];
        if (!tallasMap[colorName].includes(tallaVal)) {
          tallasMap[colorName].push(tallaVal);
        }
        const currentCount = parseInt(stockMap[comboKey] || '0', 10);
        stockMap[comboKey] = String(currentCount + 1);
        if (!origPieceMap[comboKey]) origPieceMap[comboKey] = [];
        origPieceMap[comboKey].push(pz);
      });
    }

    setSelectedColores(Array.from(coloresSet));
    setColorTallasMap(tallasMap);
    setComboStock(stockMap);
    setOriginalVariantesMap(origVarMap);
    setOriginalPiezasMap(origPieceMap);
    // Reset la categoría seleccionada para que el useEffect de auto-resolución la calcule de nuevo
    setUserSelectedMainCatId(null);
  }, [isOpen, editingProduct]);

  // Sincronizar con editForm de padre si setEditForm se utiliza externamente
  useEffect(() => {
    if (setEditForm) {
      setEditForm(prev => ({ ...prev, ...formData }));
    }
  }, [formData, setEditForm]);

  // Resolver Categoría Principal activa
  // Se evalúa de manera síncrona y reactiva en cada render sin depender de timers o efectos:
  const activeMainCatId = useMemo(() => {
    // 1. Si el usuario seleccionó manualmente una categoría principal, respetamos su selección
    if (userSelectedMainCatId !== null && userSelectedMainCatId !== undefined && userSelectedMainCatId !== '') {
      return String(userSelectedMainCatId);
    }

    // 2. Directo desde la información de relaciones del producto
    if (editingProduct?.categoria?.id_inventario) {
      return String(editingProduct.categoria.id_inventario);
    }

    const targetSubId = String(formData.id_categoria || editingProduct?.id_categoria || editingProduct?.categoria?.id || editingProduct?.categoria?.id_categoria || '');
    if (targetSubId) {
      // 3. Buscar en mainCategoriesList si alguna categoría principal contiene esta subcategoría en su array .categorias
      const mains = mainCategoriesList.length > 0 ? mainCategoriesList : (categories || []);
      for (const mainCat of mains) {
        if (Array.isArray(mainCat.categorias)) {
          const found = mainCat.categorias.some(s => String(s.id_categoria ?? s.id) === targetSubId || String(s.slug ?? '') === targetSubId);
          if (found) return String(mainCat.id_inventario ?? mainCat.id);
        }
      }

      // 4. Buscar en la lista global de subcategorías
      const allSubs = subCategoriesList.length > 0 ? subCategoriesList : (subcategories || []);
      const foundSub = allSubs.find(s =>
        String(s.id_categoria ?? s.id) === targetSubId ||
        String(s.slug ?? '') === targetSubId ||
        (s.nombre && editingProduct?.categoria?.nombre && String(s.nombre).toLowerCase() === String(editingProduct.categoria.nombre).toLowerCase())
      );

      if (foundSub) {
        const parentId = foundSub.id_inventario ?? foundSub.inventario?.id_inventario ?? foundSub.inventario?.id;
        if (parentId) return String(parentId);
      }
    }

    return '';
  }, [userSelectedMainCatId, editingProduct, formData.id_categoria, mainCategoriesList, categories, subCategoriesList, subcategories]);

  // Subcategorías filtradas según la categoría principal activa
  const filteredSubcategories = useMemo(() => {
    const allSubs = subCategoriesList.length > 0 ? subCategoriesList : (subcategories || []);
    if (!activeMainCatId) return allSubs;
    const filtered = allSubs.filter(sub => {
      const parentId = sub.id_inventario ?? sub.inventario?.id_inventario ?? sub.inventario?.id;
      return String(parentId) === String(activeMainCatId);
    });
    return filtered.length > 0 ? filtered : allSubs;
  }, [subCategoriesList, subcategories, activeMainCatId]);


  // Catálogo completo de colores
  const allColorsList = useMemo(() => {
    const combined = [...(fetchedColores || []), ...(colorCatalog || []), ...extraColors];
    const seen = new Set();
    return combined.filter(c => {
      const key = c.nombre?.toLowerCase()?.trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [fetchedColores, colorCatalog, extraColors]);

  const filteredColors = useMemo(() => {
    let list = [...allColorsList];
    if (selectedColorFamily !== 'Todos') {
      list = list.filter(c => getColorFamily(c.nombre) === selectedColorFamily);
    }
    if (busquedaColor.trim()) {
      list = list.filter(c => c.nombre.toLowerCase().includes(busquedaColor.toLowerCase()));
    }
    return list.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
  }, [allColorsList, busquedaColor, selectedColorFamily]);

  // Gotero EyeDropper
  const handleOpenDropper = async () => {
    if (typeof window !== 'undefined' && window.EyeDropper) {
      try {
        setIsSamplingColor(true);
        await new Promise(r => setTimeout(r, 120));
        const dropper = new window.EyeDropper();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          setNewColorHex(result.sRGBHex);
          const detected = getColorNameFromHex(result.sRGBHex);
          if (detected) setNewColorName(detected);
        }
      } catch (e) {
        // cancel
      } finally {
        setIsSamplingColor(false);
      }
    }
  };

  // Guardar nuevo color
  const handleSaveNewColor = async (e) => {
    if (e) e.preventDefault();
    const trimmed = newColorName.trim();
    if (!trimmed) {
      setColorError('El nombre del color es obligatorio.');
      return;
    }
    setSavingNewColor(true);
    setColorError(null);
    try {
      const res = await api.inventario.colores.crear({
        nombre: trimmed,
        codigo_hex: newColorHex || '#000000',
      });
      const createdColor = res.data?.data || res.data || { nombre: trimmed, codigo_hex: newColorHex };
      setExtraColors(prev => [...prev, createdColor]);
      if (onColorCreated) onColorCreated(createdColor);

      // Auto-seleccionar
      toggleColorSelection(createdColor.nombre);
      setShowCreateColorModal(false);
      setNewColorName('');
      setNewColorHex('#E31E24');
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.nombre?.[0] || 'Error al registrar el nuevo color.';
      setColorError(msg);
    } finally {
      setSavingNewColor(false);
    }
  };

  // Selección de colores
  const toggleColorSelection = (colorName) => {
    if (selectedColores.includes(colorName)) {
      setSelectedColores(prev => prev.filter(c => c !== colorName));
      setColorTallasMap(prev => {
        const copy = { ...prev };
        delete copy[colorName];
        return copy;
      });
    } else {
      setSelectedColores(prev => {
        // Al agregar un color real, descartamos automáticamente el ficticio 'Color Único'
        const sinFicticio = prev.filter(c => c !== 'Color Único' && c !== 'color unico');
        return [...sinFicticio, colorName];
      });
      setColorTallasMap(prev => {
        const copy = { ...prev };
        delete copy['Color Único'];
        delete copy['color unico'];
        return {
          ...copy,
          [colorName]: prev[colorName] || []
        };
      });
    }
  };

  // Selección de tallas
  const toggleTallaForColor = (colorName, tallaVal) => {
    const currentTallas = colorTallasMap[colorName] || [];
    const isSelected = currentTallas.includes(tallaVal);
    const nextTallas = isSelected
      ? currentTallas.filter(t => t !== tallaVal)
      : [...currentTallas, tallaVal];

    setColorTallasMap(prev => ({
      ...prev,
      [colorName]: nextTallas
    }));

    if (!isSelected) {
      const comboKey = makeComboKey(tallaVal, colorName);
      setComboStock(prev => {
        if (prev[comboKey] !== undefined && prev[comboKey] !== '') return prev;
        return {
          ...prev,
          [comboKey]: '1'
        };
      });
    }
  };

  // Asignar cantidad masiva a todas las tallas seleccionadas de todos los colores
  const handleApplyBulkStock = () => {
    const qty = parseInt(bulkStockQty, 10);
    if (isNaN(qty) || qty < 0) return;
    const strQty = String(qty);
    setComboStock(prev => {
      const next = { ...prev };
      selectedColores.forEach(c => {
        const tallas = colorTallasMap[c] || [];
        const tallasList = tallas.length > 0 ? tallas : ['Única'];
        tallasList.forEach(t => {
          const normKey = makeComboKey(t, c);
          next[normKey] = strQty;
        });
      });
      return next;
    });
  };

  // Controles de stock y cantidades
  const handleStockChange = (tallaVal, colorName, value) => {
    const normKey = colorName !== undefined ? makeComboKey(tallaVal, colorName) : tallaVal;
    if (value === '') {
      setComboStock(prev => ({ ...prev, [normKey]: '' }));
      return;
    }
    const valInt = parseInt(value, 10);
    if (!isNaN(valInt) && valInt >= 0) {
      setComboStock(prev => ({ ...prev, [normKey]: String(valInt) }));
    }
  };

  const handleIncrementStock = (tallaVal, colorName) => {
    const normKey = colorName !== undefined ? makeComboKey(tallaVal, colorName) : tallaVal;
    setComboStock(prev => {
      const current = parseInt(prev[normKey] ?? '0', 10) || 0;
      return { ...prev, [normKey]: String(current + 1) };
    });
  };

  const handleDecrementStock = (tallaVal, colorName) => {
    const normKey = colorName !== undefined ? makeComboKey(tallaVal, colorName) : tallaVal;
    setComboStock(prev => {
      const current = parseInt(prev[normKey] ?? '0', 10) || 0;
      if (current <= 0) return prev;
      return { ...prev, [normKey]: String(current - 1) };
    });
  };

  const getColorSubtotal = (colorName) => {
    const tallas = colorTallasMap[colorName] || [];
    if (tallas.length === 0) {
      const key = makeComboKey('Única', colorName);
      return parseInt(comboStock[key] ?? '0', 10) || 0;
    }
    return tallas.reduce((sum, tallaVal) => {
      const key = makeComboKey(tallaVal, colorName);
      return sum + (parseInt(comboStock[key] ?? '0', 10) || 0);
    }, 0);
  };

  const totalCalculatedStock = useMemo(() => {
    if (selectedColores.length === 0) return 0;
    return selectedColores.reduce((total, colorName) => total + getColorSubtotal(colorName), 0);
  }, [selectedColores, colorTallasMap, comboStock]);

  // Carga y compresión de fotos
  const processSelectedFile = async (rawFile, key) => {
    if (!rawFile) return;
    if (!rawFile.type.startsWith('image/')) {
      alert("Por favor seleccione un archivo de imagen válido (JPG, PNG, WEBP).");
      return;
    }

    setCompressing(prev => ({ ...prev, [key]: true }));
    try {
      const compressed = await compressImage(rawFile, {
        maxWidthOrHeight: 1200,
        quality: 0.8,
        fileType: 'image/webp'
      });

      if (key === 'foto_frente') setFotoFrente(compressed);
      else if (key === 'foto_atras') setFotoAtras(compressed);
      else if (key === 'foto_costado') setFotoCostado(compressed);
      else if (key === 'foto_detalle') setFotoDetalle(compressed);

      if (setEditForm) {
        setEditForm(prev => ({ ...prev, [key]: compressed }));
      }
    } catch (err) {
      console.error("Error al comprimir foto:", err);
      if (key === 'foto_frente') setFotoFrente(rawFile);
      else if (key === 'foto_atras') setFotoAtras(rawFile);
      else if (key === 'foto_costado') setFotoCostado(rawFile);
      else if (key === 'foto_detalle') setFotoDetalle(rawFile);

      if (setEditForm) {
        setEditForm(prev => ({ ...prev, [key]: rawFile }));
      }
    } finally {
      setCompressing(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleCardClick = (slotKey) => {
    setActiveSlotTargetKey(slotKey);
    if (selectedUploadMode === 'galeria') {
      if (fileInputRef.current) fileInputRef.current.click();
    } else if (selectedUploadMode === 'camara_movil') {
      if (cameraMobileInputRef.current) cameraMobileInputRef.current.click();
    } else if (selectedUploadMode === 'webcam') {
      const idx = photoSlots.findIndex(s => s.key === slotKey);
      setFastSlotIndex(idx >= 0 ? idx : 0);
      setFastCameraModal(true);
    }
  };

  const handleFileInputChange = (e) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (rawFile && activeSlotTargetKey) {
      processSelectedFile(rawFile, activeSlotTargetKey);
    }
  };

  const handleRemovePhoto = (slotKey) => {
    if (slotKey === 'foto_frente') setFotoFrente(null);
    else if (slotKey === 'foto_atras') setFotoAtras(null);
    else if (slotKey === 'foto_costado') setFotoCostado(null);
    else if (slotKey === 'foto_detalle') setFotoDetalle(null);

    setCurrentExistingPhotos(prev => ({ ...prev, [slotKey]: null }));
    setDeletedPhotoSlots(prev => ({ ...prev, [slotKey]: true }));

    if (setEditForm) {
      setEditForm(prev => ({
        ...prev,
        [slotKey]: null,
        [`eliminar_${slotKey}`]: true
      }));
    }
  };

  // Definición de las 4 tarjetas de fotografías
  const photoSlots = useMemo(() => [
    {
      key: 'foto_frente',
      label: 'Frente (Principal)',
      isPrincipal: true,
      file: fotoFrente,
      existingUrl: currentExistingPhotos.foto_frente,
      onRemove: () => handleRemovePhoto('foto_frente'),
    },
    {
      key: 'foto_atras',
      label: 'Atrás',
      isPrincipal: false,
      file: fotoAtras,
      existingUrl: currentExistingPhotos.foto_atras,
      onRemove: () => handleRemovePhoto('foto_atras'),
    },
    {
      key: 'foto_costado',
      label: 'Costado',
      isPrincipal: false,
      file: fotoCostado,
      existingUrl: currentExistingPhotos.foto_costado,
      onRemove: () => handleRemovePhoto('foto_costado'),
    },
    {
      key: 'foto_detalle',
      label: 'Detalle',
      isPrincipal: false,
      file: fotoDetalle,
      existingUrl: currentExistingPhotos.foto_detalle,
      onRemove: () => handleRemovePhoto('foto_detalle'),
    },
  ], [fotoFrente, fotoAtras, fotoCostado, fotoDetalle, currentExistingPhotos]);

  const photoCount = photoSlots.filter(s => !!s.file || !!s.existingUrl).length;

  // Cámara snapshot helper
  const dataURLtoFile = (dataurl, filename) => {
    try {
      const arr = dataurl.split(',');
      const mime = arr[0].match(/:(.*?);/)[1];
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) u8arr[n] = bstr.charCodeAt(n);
      return new File([u8arr], filename, { type: mime });
    } catch (e) {
      return null;
    }
  };

  const takeSnapshot = () => {
    if (!webcamRef.current) return;
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return;
    const currentSlot = photoSlots[fastSlotIndex];
    const fileObj = dataURLtoFile(imageSrc, `foto_${currentSlot.key}_${Date.now()}.jpg`);
    if (fileObj) setCapturedSnapshot(fileObj);
  };

  const confirmAndNextSlot = () => {
    if (!capturedSnapshot) return;
    const currentSlot = photoSlots[fastSlotIndex];
    processSelectedFile(capturedSnapshot, currentSlot.key);
    setCapturedSnapshot(null);
    if (fastSlotIndex + 1 < photoSlots.length) {
      setFastSlotIndex(prev => prev + 1);
    } else {
      setFastCameraModal(false);
    }
  };

  const confirmAndFinish = () => {
    if (!capturedSnapshot) return;
    const currentSlot = photoSlots[fastSlotIndex];
    processSelectedFile(capturedSnapshot, currentSlot.key);
    setFastCameraModal(false);
  };

  useEffect(() => {
    if (!capturedSnapshot) {
      setCapturedSnapshotUrl(null);
      return;
    }
    const url = URL.createObjectURL(capturedSnapshot);
    setCapturedSnapshotUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [capturedSnapshot]);

  // Manejo del Submit Completo (Producto + Variantes y Existencias sincronizadas)
  const handleInternalSubmit = async (e) => {
    if (e) e.preventDefault();
    if (loadingInternal || isSubmitting) return;

    if (!formData.nombre_p.trim() || !formData.precio_venta_base) {
      alert("Por favor complete los campos obligatorios: Nombre y Precio de Venta.");
      return;
    }

    if (!editingProduct?.id) return;

    // Si el tipo de manejo cambió y ya hay inventario, pedir confirmación
    const tipoManejoActual = editingProduct?.tipo_manejo ?? null;
    if (formData.tipo_manejo !== tipoManejoActual) {
      const tieneInventario = (
        (editingProduct.variantes && editingProduct.variantes.length > 0) ||
        (editingProduct.piezas_unicas && editingProduct.piezas_unicas.length > 0)
      );
      if (tieneInventario) {
        const tipoNuevo = formData.tipo_manejo === 'pieza_unica' ? 'Pieza Única' : 'Stock Variado (Tallas/Colores)';
        const tipoAnterior = formData.tipo_manejo === 'pieza_unica' ? 'Stock Variado' : 'Pieza Única';
        const confirmar = window.confirm(
          `⚠️ ATENCIÓN: Estás cambiando el tipo de inventario de "${tipoAnterior}" a "${tipoNuevo}".

Todo el inventario actual (piezas/variantes registradas) será archivado automáticamente.

¿Deseas continuar?`
        );
        if (!confirmar) return;
      }
    }

    setLoadingInternal(true);
    const syncErrors = [];
    try {
      // Resolutores seguros de talla y color
      const resolveTallaId = (tallaVal) => {
        if (!tallaVal || tallaVal === 'Única') return null;
        const clean = String(tallaVal).toLowerCase().trim();
        const allSizes = [...(fetchedTallas || []), ...(sizeCatalog || [])];
        const match = allSizes.find(s => 
          String(s.valor || s.nombre || s.talla || '').toLowerCase().trim() === clean
        );
        return match ? (match.id_talla ?? match.id) : null;
      };

      const resolveColorId = (colorName) => {
        if (!colorName || colorName === 'Color Único' || colorName === 'color unico') return null;
        const clean = String(colorName).toLowerCase().trim();
        const match = (allColorsList || []).find(c => 
          String(c.nombre || c.color || '').toLowerCase().trim() === clean
        );
        return match ? (match.id_color ?? match.id) : null;
      };

      // Solo incluir tipo_manejo si cambió respecto al producto original.
      // Evita falsos positivos en la validación del backend (Enum vs string).
      const tipoManejoOriginal = editingProduct?.tipo_manejo ?? null;
      const tipoManejoChanged = formData.tipo_manejo !== tipoManejoOriginal;
      // Tipo efectivo: si no cambió, el tipo vigente es el original del producto
      const tipoManejoEfectivo = tipoManejoChanged ? formData.tipo_manejo : tipoManejoOriginal;
      const esPiezaUnica = tipoManejoEfectivo === 'pieza_unica';

      // Si el tipo de inventario es 'stock', construir payload de variantes para guardado atómico
      let variantesPayload = null;
      if (tipoManejoEfectivo === 'stock') {
        variantesPayload = [];
        const coloresValidos = selectedColores.filter(c => !(selectedColores.length > 1 && (c === 'Color Único' || c === 'color unico')));
        coloresValidos.forEach(colorName => {
          const tallas = colorTallasMap[colorName] || [];
          const tallasList = tallas.length > 0 ? tallas : [null];

          tallasList.forEach(tallaVal => {
            const comboKey = makeComboKey(tallaVal, colorName);
            const stockFromState = comboStock[comboKey];
            let targetStock = stockFromState !== undefined && stockFromState !== '' 
              ? parseInt(stockFromState, 10) 
              : 1;
            if (isNaN(targetStock) || targetStock < 0) targetStock = 1;

            const existingVar = originalVariantesMap[comboKey];
            const idTalla = resolveTallaId(tallaVal);
            const idColor = resolveColorId(colorName);

            variantesPayload.push({
              ...(existingVar ? { id_variante: existingVar.id || existingVar.id_variante } : {}),
              id_talla: idTalla,
              id_color: idColor,
              talla: tallaVal || null,
              color: (colorName !== 'Color Único' && colorName !== 'color unico') ? colorName : null,
              stock_actual: targetStock,
              precio_venta: formData.precio_venta_base ? parseFloat(formData.precio_venta_base) : null,
              activo: true,
            });
          });
        });
      }

      const hasFiles = Boolean(fotoFrente || fotoAtras || fotoCostado || fotoDetalle);
      let payload;

      if (hasFiles) {
        payload = new FormData();
        payload.append('nombre_p', formData.nombre_p);
        if (formData.descripcion) payload.append('descripcion', formData.descripcion);
        if (formData.id_categoria) payload.append('id_categoria', formData.id_categoria);
        // Solo enviar tipo_manejo si cambió
        if (tipoManejoChanged) payload.append('tipo_manejo', formData.tipo_manejo);
        if (formData.id_marca) payload.append('id_marca', formData.id_marca);
        payload.append('permite_alquiler', formData.permite_alquiler ? '1' : '0');
        if (isAdmin && formData.precio_compra) payload.append('precio_compra', formData.precio_compra);
        payload.append('precio_venta_base', formData.precio_venta_base);
        if (formData.permite_alquiler && formData.precio_alquiler_base) {
          payload.append('precio_alquiler_base', formData.precio_alquiler_base);
        }
        // Solo enviar stock_minimo si el tipo efectivo NO es pieza_unica
        if (!esPiezaUnica) {
          payload.append('stock_minimo', formData.stock_minimo || 2);
        }
        payload.append('activo', '1');

        if (fotoFrente) payload.append('foto_frente', fotoFrente);
        if (fotoAtras) payload.append('foto_atras', fotoAtras);
        if (fotoCostado) payload.append('foto_costado', fotoCostado);
        if (fotoDetalle) payload.append('foto_detalle', fotoDetalle);

        if (deletedPhotoSlots.foto_atras) payload.append('eliminar_foto_atras', '1');
        if (deletedPhotoSlots.foto_costado) payload.append('eliminar_foto_costado', '1');
        if (deletedPhotoSlots.foto_detalle) payload.append('eliminar_foto_detalle', '1');

        if (variantesPayload) {
          payload.append('variantes', JSON.stringify(variantesPayload));
        }
      } else {
        payload = {
          nombre_p: formData.nombre_p,
          descripcion: formData.descripcion,
          id_categoria: formData.id_categoria ? parseInt(formData.id_categoria, 10) : undefined,
          // Solo enviar tipo_manejo si cambió
          ...(tipoManejoChanged ? { tipo_manejo: formData.tipo_manejo } : {}),
          id_marca: formData.id_marca ? parseInt(formData.id_marca, 10) : null,
          permite_alquiler: formData.permite_alquiler,
          ...(isAdmin && formData.precio_compra ? { precio_compra: parseFloat(formData.precio_compra) } : {}),
          precio_venta_base: parseFloat(formData.precio_venta_base),
          precio_alquiler_base: formData.permite_alquiler && formData.precio_alquiler_base ? parseFloat(formData.precio_alquiler_base) : null,
          // Solo incluir stock_minimo si el tipo efectivo NO es pieza_unica (omitir el campo = 'sometimes' lo ignora)
          ...(!esPiezaUnica ? { stock_minimo: parseInt(formData.stock_minimo, 10) || 2 } : {}),
          activo: true,
          eliminar_foto_atras: deletedPhotoSlots.foto_atras ? true : undefined,
          eliminar_foto_costado: deletedPhotoSlots.foto_costado ? true : undefined,
          eliminar_foto_detalle: deletedPhotoSlots.foto_detalle ? true : undefined,
          ...(variantesPayload ? { variantes: variantesPayload } : {}),
        };
      }

      // 1. Actualizar Producto Principal y Variantes en Backend (Transacción Atómica)
      const updateRes = await api.inventario.productos.actualizar(editingProduct.id, payload);
      const updatedProduct = updateRes?.data?.data || updateRes?.data || null;

      // 3. Sincronizar Piezas Únicas (tipo_manejo === 'pieza_unica')
      if (tipoManejoEfectivo === 'pieza_unica') {
        const activeComboKeys = new Set();
        const piecePromises = [];

        selectedColores.forEach(colorName => {
          const tallas = colorTallasMap[colorName] || [];
          const tallasList = tallas.length > 0 ? tallas : [null];

          tallasList.forEach(tallaVal => {
            const comboKey = makeComboKey(tallaVal, colorName);
            activeComboKeys.add(comboKey);
            // Buscar el stock por clave exacta primero; si no existe, buscar por sufijo de color
            // para tolerar diferencias de normalización de talla entre carga y submit.
            // Fallback seguro: '0' (no crear piezas fantasma)
            const normalizedColor = String(colorName || 'Color Único').trim().toLowerCase();
            let rawStockVal = comboStock[comboKey];
            if (rawStockVal === undefined) {
              // Búsqueda por sufijo de color para tolerar talla normalizada diferente
              const altKey = Object.keys(comboStock).find(k => k.endsWith(`_${normalizedColor}`) && comboStock[k] !== undefined);
              rawStockVal = altKey ? comboStock[altKey] : undefined;
            }
            const targetQty = parseInt(rawStockVal ?? '0', 10) || 0;
            const existingPieces = originalPiezasMap[comboKey] || (() => {
              // Igual: buscar en originalPiezasMap por sufijo de color si la clave exacta no existe
              const altKey = Object.keys(originalPiezasMap).find(k => k.endsWith(`_${normalizedColor}`));
              return altKey ? originalPiezasMap[altKey] : [];
            })();
            const currentQty = existingPieces.length;

            const idTalla = resolveTallaId(tallaVal);
            const idColor = resolveColorId(colorName);

            // Si se agregaron más unidades / piezas para esta talla y color
            if (targetQty > currentQty) {
              const toCreateCount = targetQty - currentQty;
              for (let i = 0; i < toCreateCount; i++) {
                piecePromises.push(
                  api.inventario.piezasUnicas.crear({
                    id_producto: editingProduct.id,
                    id_talla: idTalla,
                    id_color: idColor,
                    talla: tallaVal || null,
                    color: colorName || null,
                    estado: 'disponible',
                    precio_venta: formData.precio_venta_base ? parseFloat(formData.precio_venta_base) : null,
                    precio_alquiler: formData.permite_alquiler && formData.precio_alquiler_base ? parseFloat(formData.precio_alquiler_base) : null,
                    // Truncar notas a 290 chars para no exceder max:300 del backend
                    notas: formData.descripcion ? formData.descripcion.substring(0, 290) : null
                  })
                );
              }
            } else if (targetQty < currentQty) {
              // NEG-2 fix: solo operar sobre piezas 'disponible' — las vendidas/alquiladas
              // el backend las rechaza y no se pueden reducir de esa forma
              const disponiblePieces = existingPieces.filter(
                p => !p.estado || p.estado === 'disponible'
              );
              const toDeleteCount = Math.min(currentQty - targetQty, disponiblePieces.length);
              const piecesToRemove = disponiblePieces.slice(-toDeleteCount);
              piecesToRemove.forEach(p => {
                const pieceId = p.id || p.id_pieza;
                piecePromises.push(
                  api.inventario.piezasUnicas.eliminar(pieceId).catch(() =>
                    api.inventario.piezasUnicas.actualizar(pieceId, { estado: 'baja' })
                  )
                );
              });
            }
          });
        });

        // Piezas de combinaciones totalmente deseleccionadas
        // NEG-2 fix: solo operar sobre las disponibles
        Object.entries(originalPiezasMap).forEach(([origKey, pieces]) => {
          if (!activeComboKeys.has(origKey)) {
            (pieces || [])
              .filter(p => !p.estado || p.estado === 'disponible')
              .forEach(p => {
                const pieceId = p.id || p.id_pieza;
                piecePromises.push(
                  api.inventario.piezasUnicas.eliminar(pieceId).catch(() =>
                    api.inventario.piezasUnicas.actualizar(pieceId, { estado: 'baja' })
                  )
                );
              });
          }
        });

        if (piecePromises.length > 0) {
          // LOW-1 fix: allSettled para no abortar en fallo parcial
          const pieceResults = await Promise.allSettled(piecePromises);
          const pieceFailures = pieceResults.filter(r => r.status === 'rejected');
          if (pieceFailures.length > 0) {
            const errMsgs = pieceFailures
              .map(f => f.reason?.response?.data?.message || 'Error desconocido');
            console.warn('Algunas piezas no pudieron sincronizarse:', errMsgs.join(', '));
            syncErrors.push(...errMsgs.map(m => `Pieza: ${m}`));
          }
        }
      }

      if (onProductUpdated) onProductUpdated(updatedProduct);
      onClose();

      if (syncErrors.length > 0) {
        alert(`El producto se guardó, pero algunas variantes/piezas no pudieron sincronizarse:\n\n${syncErrors.join('\n')}`);
      }
    } catch (err) {
      console.error("Error al actualizar producto:", err);
      const errors = err.response?.data?.errors;
      const msg = errors ? Object.values(errors).flat().join(" ") : (err.response?.data?.message || "Error al actualizar el producto.");
      alert(msg);
    } finally {
      setLoadingInternal(false);
    }
  };

  const tooltipPermission = !canEditAdvanced ? "No tienes permiso para editar este campo" : undefined;
  const tooltipInventory = hasInventory ? "No se puede cambiar el tipo de manejo de un producto con variantes o piezas ya registradas" : undefined;

  return (
    <>
      {/* Inputs Ocultos de Archivos y Cámara */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        type="file"
        ref={cameraMobileInputRef}
        accept="image/*"
        capture="environment"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="5xl"
        title={
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-red-50 flex items-center justify-center text-[#E31E24] shadow-xs">
              <Edit3 size={20} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-black text-base text-neutral-800 uppercase tracking-wide">
                  Edición de Producto
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-neutral-100 text-neutral-600 border border-neutral-200">
                  {formData.tipo_manejo === 'pieza_unica' ? 'P. Única' : 'Stock Variado'}
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 font-bold">
                {formData.nombre_p ? `Editando: ${formData.nombre_p}` : 'Actualice los datos generales, tallas, colores y fotos'}
              </p>
            </div>
          </div>
        }
      >
        <form onSubmit={onSubmit || handleInternalSubmit} className="space-y-5 text-xs font-semibold text-neutral-700">
          
          {/* Banner Informativo si aplica bloqueo de permisos */}
          {!canEditAdvanced && (
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-2xl flex items-center space-x-2 text-amber-800 text-[11px] font-bold">
              <Lock size={14} className="text-amber-600 shrink-0" />
              <span>Los campos avanzados están bloqueados por política de permisos de usuario.</span>
            </div>
          )}

          {/* CUADRÍCULA SUPERIOR 2 COLUMNAS (EXACTAMENTE IGUAL A PRODUCTOFORMMODAL) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            
            {/* COLUMNA 1: IDENTIFICACIÓN, CATEGORÍAS Y PRECIOS */}
            <div className="space-y-4">
              
              {/* 1. CLASIFICACIÓN & IDENTIFICACIÓN */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">1. Identificación y Categoría</span>
                  <span className="text-[9px] font-black text-[#E31E24] bg-red-50 px-2 py-0.5 rounded-md border border-red-200/50">Campos Obligatorios *</span>
                </div>
                
                {/* Categoría Principal & Subcategoría */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col space-y-1" title={tooltipPermission}>
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider h-4 block leading-4 truncate">
                      Categoría Principal *
                    </label>
                    <select
                      value={activeMainCatId}
                      onChange={(e) => {
                        const mainId = e.target.value;
                        setUserSelectedMainCatId(mainId);
                        if (!mainId) {
                          setFormData(prev => ({ ...prev, id_categoria: '' }));
                          return;
                        }
                        const allSubs = subCategoriesList.length > 0 ? subCategoriesList : subcategories;
                        // CategoriaInventarioResource: parentId = sub.inventario.id
                        const subs = allSubs.filter(sub =>
                          String(sub.inventario?.id ?? sub.id_inventario ?? sub.inventario_id) === String(mainId)
                        );
                        // Solo cambiar la subcategoría si la actual no pertenece a la nueva categoría principal
                        const currentSubBelongsToMain = subs.some(
                          s => String(s.id_categoria ?? s.id) === String(formData.id_categoria)
                        );
                        if (!currentSubBelongsToMain) {
                          setFormData(prev => ({
                            ...prev,
                            id_categoria: subs.length > 0 ? String(subs[0].id_categoria ?? subs[0].id) : ''
                          }));
                        }
                      }}
                      disabled={!canEditAdvanced}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold transition-all focus:outline-none ${
                        !canEditAdvanced
                          ? 'bg-neutral-100/90 border border-neutral-200/90 text-neutral-500 cursor-not-allowed'
                          : 'bg-white border border-neutral-200 text-neutral-800 focus:border-[#E31E24]'
                      }`}
                    >
                      <option value="">-- Seleccionar Categoría --</option>
                      {mainCategoriesList.map(cat => (
                        <option key={cat.id_inventario ?? cat.id} value={cat.id_inventario ?? cat.id}>
                          {cat.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col space-y-1" title={tooltipPermission}>
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider h-4 block leading-4 truncate">
                      Subcategoría *
                    </label>
                    <select
                      value={formData.id_categoria}
                      onChange={(e) => setFormData(prev => ({ ...prev, id_categoria: e.target.value }))}
                      disabled={!canEditAdvanced || (!activeMainCatId && mainCategoriesList.length > 0)}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-bold text-neutral-800 disabled:bg-neutral-100 disabled:text-neutral-400"
                    >
                      <option value="">-- Seleccionar Subcategoría --</option>
                      {filteredSubcategories.map(sub => (
                        <option key={sub.id_categoria ?? sub.id} value={sub.id_categoria ?? sub.id}>
                          {sub.nombre ?? sub.nombre_c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Nombre del Producto */}
                <div className="flex flex-col space-y-1">
                  <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Nombre del Producto *</label>
                  <input
                    type="text"
                    value={formData.nombre_p}
                    onChange={(e) => setFormData(prev => ({ ...prev, nombre_p: e.target.value }))}
                    required
                    className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                    placeholder="ej. Vestido de Novia Princesa Marfil"
                  />
                </div>

                {/* Marca / Colección */}
                <div className="flex flex-col space-y-1">
                  <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider h-4 block leading-4 truncate">
                    Marca / Colección (Opcional)
                  </label>
                  <BrandCombobox
                    brands={brands}
                    value={formData.id_marca}
                    onChange={(id) => setFormData(prev => ({ ...prev, id_marca: id }))}
                    onAddBrand={(initialName) => handleOpenCreateBrandModal(initialName, (id) => setFormData(prev => ({ ...prev, id_marca: id })))}
                  />
                </div>

                {/* Código de Barras Principal (Solo Lectura con Código Visual) */}
                {formData.codigo_barras && (
                  <div className="flex flex-col space-y-1.5 pt-2 border-t border-neutral-100">
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center space-x-1">
                      <Barcode size={13} className="text-[#E31E24]" />
                      <span>Código de Barras Principal (Solo Lectura)</span>
                    </label>
                    <div className="flex items-center space-x-3 bg-white p-2.5 rounded-xl border border-neutral-200">
                      <span className="font-mono font-black text-xs text-neutral-700 px-2 py-1 bg-neutral-100 rounded-lg">
                        {formData.codigo_barras}
                      </span>
                      <div className="flex-1 overflow-hidden flex justify-center">
                        <BarcodePreview value={formData.codigo_barras} height={28} width={1.2} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. MODALIDAD & PRECIOS */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-3">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">2. Modalidad de Negocio & Precios</span>

                {/* Tipo de Manejo de Inventario & Permite Alquiler */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1" title={tooltipInventory || tooltipPermission}>
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider flex items-center space-x-1">
                      <span>Tipo de Inventario *</span>
                      {!canEditAdvanced && <Lock size={10} className="text-neutral-400" />}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={!canEditAdvanced}
                        onClick={() => {
                          setFormData(prev => ({ ...prev, tipo_manejo: 'stock' }));
                          setSelectedColores(prev => {
                            if (prev.length === 1 && (prev[0] === 'Color Único' || prev[0] === 'color unico')) {
                              return [];
                            }
                            return prev.filter(c => c !== 'Color Único' && c !== 'color unico');
                          });
                          setColorTallasMap(prev => {
                            const copy = { ...prev };
                            delete copy['Color Único'];
                            delete copy['color unico'];
                            return copy;
                          });
                        }}
                        className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all truncate ${
                          formData.tipo_manejo === 'stock'
                            ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                        } ${!canEditAdvanced ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        Stock Variado
                      </button>
                      <button
                        type="button"
                        disabled={!canEditAdvanced}
                        onClick={() => setFormData(prev => ({ ...prev, tipo_manejo: 'pieza_unica' }))}
                        className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all truncate ${
                          formData.tipo_manejo === 'pieza_unica'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                        } ${!canEditAdvanced ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        P. Única
                      </button>
                    </div>
                  </div>

                  {/* Toggle Permite Alquiler */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block">¿Permite Alquiler? *</label>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ 
                        ...prev, 
                        permite_alquiler: !prev.permite_alquiler,
                        precio_alquiler_base: prev.permite_alquiler ? '' : prev.precio_alquiler_base
                      }))}
                      className={`w-full py-2 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center space-x-2 ${
                        formData.permite_alquiler
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                      }`}
                    >
                      <CheckCircle2 size={14} className={formData.permite_alquiler ? 'opacity-100' : 'opacity-30'} />
                      <span className="truncate">{formData.permite_alquiler ? 'Sí, para Alquiler' : 'No, Solo Venta'}</span>
                    </button>
                  </div>
                </div>

                {/* Stock Mínimo */}
                {formData.tipo_manejo === 'stock' && (
                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Stock Mínimo de Alerta *</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.stock_minimo !== undefined && formData.stock_minimo !== null ? formData.stock_minimo : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || (!isNaN(val) && parseInt(val, 10) >= 0)) {
                          setFormData(prev => ({ ...prev, stock_minimo: val }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                      placeholder="ej. 2"
                    />
                  </div>
                )}

                {/* Precios Compra y Venta */}
                <div className={`grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-2' : ''} gap-2.5 pt-0.5`}>
                  {isAdmin && (
                    <div className="flex flex-col space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Precio Compra (Bs) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.precio_compra}
                        onChange={(e) => setFormData(prev => ({ ...prev, precio_compra: e.target.value }))}
                        className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                        placeholder="Costo de inversión (Capital)"
                      />
                    </div>
                  )}

                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Precio Venta (Bs) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={formData.precio_venta_base}
                      onChange={(e) => setFormData(prev => ({ ...prev, precio_venta_base: e.target.value }))}
                      required
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                      placeholder="Precio de catálogo"
                    />
                  </div>
                </div>

                {/* Precio Alquiler Base */}
                {formData.permite_alquiler && (
                  <div className="flex flex-col space-y-1 pt-1 border-t border-neutral-100">
                    <label className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Precio Alquiler Base (Bs) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={formData.precio_alquiler_base}
                      onChange={(e) => setFormData(prev => ({ ...prev, precio_alquiler_base: e.target.value }))}
                      required={formData.permite_alquiler}
                      className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-200 rounded-xl focus:outline-none focus:border-emerald-600 text-xs font-bold text-emerald-900"
                      placeholder="Precio de renta por evento"
                    />
                  </div>
                )}
              </div>

            </div>

            {/* COLUMNA 2: FOTOGRAFÍAS Y DESCRIPCIÓN */}
            <div className="space-y-4">
              
              {/* 3. MÓDULO FOTOGRAFÍAS */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-2.5" title={tooltipPermission}>
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-xs font-black text-neutral-800 uppercase tracking-wide flex items-center space-x-1.5">
                      <span>3. Fotografías del Producto</span>
                      {!canEditAdvanced && <Lock size={12} className="text-neutral-400" />}
                    </h4>
                    <p className="text-[10px] text-neutral-400 font-bold mt-0.5">
                      Frontal obligatoria · Compresión WebP automática
                    </p>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-black text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded-lg">
                      {photoCount}/4
                    </span>

                    {/* Selector de Modo */}
                    {canEditAdvanced && (
                      <div className="bg-neutral-100/90 p-0.5 rounded-lg flex items-center space-x-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUploadMode('galeria')}
                          className={`p-1 rounded-md transition-all cursor-pointer flex items-center justify-center ${
                            selectedUploadMode === 'galeria'
                              ? 'bg-[#E31E24] text-white shadow-2xs'
                              : 'text-neutral-500 hover:bg-neutral-200/60'
                          }`}
                          title="Galería de archivos"
                        >
                          <FolderOpen size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedUploadMode('camara_movil')}
                          className={`p-1 rounded-md transition-all cursor-pointer flex items-center justify-center ${
                            selectedUploadMode === 'camara_movil'
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'text-neutral-500 hover:bg-neutral-200/60'
                          }`}
                          title="Cámara del dispositivo"
                        >
                          <Camera size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedUploadMode('webcam')}
                          className={`p-1 rounded-md transition-all cursor-pointer flex items-center justify-center ${
                            selectedUploadMode === 'webcam'
                              ? 'bg-purple-600 text-white shadow-2xs'
                              : 'text-neutral-500 hover:bg-neutral-200/60'
                          }`}
                          title="Webcam Live"
                        >
                          <RefreshCw size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Cuadrícula de 4 Fotos Grandes 2x2 */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {photoSlots.map(slot => (
                    <EditPhotoCardSlot
                      key={slot.key}
                      slot={slot}
                      compressing={compressing[slot.key]}
                      onClickCard={handleCardClick}
                      setPreviewModalUrl={setPreviewModalUrl}
                      onFileDrop={processSelectedFile}
                      canEdit={canEditAdvanced}
                    />
                  ))}
                </div>
              </div>

              {/* 4. DESCRIPCIÓN & NOTAS */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-2">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">4. Descripción & Notas Adicionales</span>
                <textarea
                  rows={3}
                  value={formData.descripcion}
                  onChange={(e) => setFormData(prev => ({ ...prev, descripcion: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold resize-none"
                  placeholder="Detalles sobre telas, pedrería, cuidados o notas del producto..."
                />
              </div>

            </div>

          </div>

          {/* ── SECCIÓN COMPLETA DE VARIANTES POR COLOR Y TALLAS (EXACTAMENTE IGUAL A PRODUCTOFORMMODAL) ── */}
          <div className="bg-neutral-50/80 rounded-3xl p-5 border border-neutral-200/80 space-y-5 shadow-xs">
            
            {/* Header General de Variantes */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200/70">
              <div className="flex items-center space-x-2.5">
                <Palette size={20} className="text-[#E31E24] shrink-0" />
                <div>
                  <h4 className="text-xs font-black text-neutral-900 uppercase tracking-wider">
                    Variantes por Color y Talla (Inventario y Existencias)
                  </h4>
                  <p className="text-[10px] text-neutral-500 font-semibold">
                    Selecciona colores, añade sus tallas y ajusta las existencias en tiempo real.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs font-black text-[#E31E24] bg-red-50 px-3.5 py-1.5 rounded-xl border border-red-200/60 shadow-2xs">
                  Total Stock: {totalCalculatedStock} u.
                </span>
              </div>
            </div>

            {/* PASO 1: SELECCIONAR / AGREGAR COLORES */}
            <div className="bg-white p-4 rounded-2xl border border-neutral-200/90 space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-[#E31E24]" />
                  <label className="text-[11px] font-black text-neutral-800 uppercase tracking-wider">
                    1. Catálogo de Colores ({selectedColores.length} seleccionados)
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={busquedaColor}
                    onChange={(e) => setBusquedaColor(e.target.value)}
                    placeholder="🔍 Buscar color..."
                    className="px-2.5 py-1 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#E31E24] bg-white w-32 sm:w-40 font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setColorError(null);
                      setShowCreateColorModal(true);
                    }}
                    className="flex items-center space-x-1 px-2.5 py-1 text-xs bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg font-bold shadow-xs transition-all cursor-pointer shrink-0"
                    title="Crear un nuevo color y agregarlo al catálogo"
                  >
                    <Plus size={13} />
                    <span>Nuevo Color</span>
                  </button>
                  {selectedColores.length > 0 && (
                    <button 
                      type="button" 
                      onClick={() => {
                        setSelectedColores([]);
                        setColorTallasMap({});
                      }} 
                      className="text-[10px] font-bold text-[#E31E24] hover:underline cursor-pointer shrink-0"
                    >
                      Limpiar ({selectedColores.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Tabs de Familias de Color */}
              <div className="flex flex-wrap gap-1">
                {['Todos', 'Neutros / Básicos', 'Rojos y Rosados', 'Azules y Celestes', 'Verdes', 'Amarillos y Naranjas', 'Lilas y Morados', 'Metálicos y Especiales'].map(fam => (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setSelectedColorFamily(fam)}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase transition-all cursor-pointer ${
                      selectedColorFamily === fam
                        ? 'bg-neutral-800 text-white shadow-2xs'
                        : 'bg-white text-neutral-500 border border-neutral-200 hover:bg-neutral-100'
                    }`}
                  >
                    {fam}
                  </button>
                ))}
              </div>

              {/* Chips de Colores */}
              <div className="p-2.5 bg-neutral-50/60 border border-neutral-200/80 rounded-xl flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {filteredColors.length === 0 ? (
                  <span className="text-xs text-neutral-400 font-medium py-1">No se encontraron colores con "{busquedaColor}"</span>
                ) : (
                  filteredColors.map(color => {
                    const isSelected = selectedColores.includes(color.nombre);
                    return (
                      <button
                        key={color.id || color.id_color || color.nombre}
                        type="button"
                        onClick={() => toggleColorSelection(color.nombre)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center space-x-1.5 ${
                          isSelected 
                            ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs shadow-[#E31E24]/20' 
                            : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100 hover:border-neutral-300'
                        }`}
                      >
                        {color.codigo_hex && (
                          <span 
                            className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0 shadow-sm" 
                            style={{ backgroundColor: color.codigo_hex }} 
                          />
                        )}
                        <span>{color.nombre}</span>
                        {isSelected && <Check size={12} className="stroke-[3] ml-0.5" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* PASO 2: TARJETAS INDIVIDUALES POR CADA COLOR */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-[#E31E24]" />
                  <label className="text-[11px] font-black text-neutral-800 uppercase tracking-wider">
                    2. Tarjetas de Tallas y Cantidades por Color
                  </label>
                </div>

                {selectedColores.length > 0 && (
                  <div className="flex items-center space-x-2 bg-neutral-100/90 px-2.5 py-1 rounded-xl border border-neutral-200">
                    <span className="text-[10px] font-bold text-neutral-600">Aplicar a todas las tallas:</span>
                    <input
                      type="number"
                      min="0"
                      value={bulkStockQty}
                      onChange={(e) => setBulkStockQty(e.target.value)}
                      className="w-12 text-center py-0.5 bg-white border border-neutral-300 rounded-lg text-xs font-black text-[#E31E24] focus:outline-none focus:border-[#E31E24]"
                      placeholder="1"
                    />
                    <button
                      type="button"
                      onClick={handleApplyBulkStock}
                      className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-900 text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shadow-2xs"
                      title="Asignar esta cantidad a todas las combinaciones de tallas y colores"
                    >
                      Aplicar
                    </button>
                  </div>
                )}
              </div>

              {selectedColores.length === 0 ? (
                <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-neutral-200 space-y-2">
                  <Palette size={28} className="mx-auto text-neutral-300 stroke-[1.5]" />
                  <h5 className="text-xs font-black text-neutral-700 uppercase">Sin colores seleccionados</h5>
                  <p className="text-[11px] text-neutral-400 max-w-md mx-auto">
                    Haz clic en los colores del catálogo arriba para abrir la tarjeta de cada color y configurar sus tallas y existencias.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {selectedColores.map((colorName) => {
                    const colorObj = allColorsList.find(c => c.nombre === colorName);
                    const colorHex = colorObj?.codigo_hex || '#444';
                    const assignedTallas = colorTallasMap[colorName] || [];
                    const currentSizeType = activeSizeTypePerColor[colorName] || Object.keys(groupedSizes)[0] || 'General';
                    const colorSubtotal = getColorSubtotal(colorName);

                    return (
                      <div 
                        key={colorName}
                        className="bg-white border border-neutral-200/90 rounded-2xl p-4 space-y-4 shadow-sm hover:border-neutral-300 transition-all"
                      >
                        {/* Header de la Tarjeta del Color */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
                          <div className="flex items-center space-x-2.5">
                            <span 
                              className="w-5 h-5 rounded-full border border-black/15 shadow-sm shrink-0" 
                              style={{ backgroundColor: colorHex }} 
                            />
                            <div>
                              <h4 className="text-xs font-black text-neutral-900 uppercase tracking-wider flex items-center space-x-1.5">
                                <span>Color: {colorName}</span>
                              </h4>
                              <p className="text-[10px] font-semibold text-neutral-400">
                                {assignedTallas.length} {assignedTallas.length === 1 ? 'talla agregada' : 'tallas agregadas'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2.5">
                            <span className="text-[11px] font-black text-neutral-700 bg-neutral-100/90 px-3 py-1 rounded-xl border border-neutral-200/70">
                              Subtotal: {colorSubtotal} u.
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleColorSelection(colorName)}
                              className="text-neutral-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                              title="Eliminar este color"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>

                        {/* Selector de Tallas para este color */}
                        <div className="space-y-2 bg-neutral-50/70 p-3 rounded-xl border border-neutral-100">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-wider">
                              Agregar tallas para {colorName}:
                            </span>

                            {/* Categorías de tallas */}
                            <div className="flex flex-wrap gap-1">
                              {Object.keys(groupedSizes).map(type => (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => setActiveSizeTypePerColor(prev => ({ ...prev, [colorName]: type }))}
                                  className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                                    currentSizeType === type
                                      ? 'bg-neutral-900 text-white shadow-2xs'
                                      : 'bg-white text-neutral-500 border border-neutral-200/80 hover:bg-neutral-100'
                                  }`}
                                >
                                  {type}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Chips de tallas disponibles */}
                          {groupedSizes[currentSizeType] && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {groupedSizes[currentSizeType].map(sizeObj => {
                                const val = sizeObj.valor;
                                const isAssigned = assignedTallas.includes(val);
                                return (
                                  <button
                                    key={sizeObj.id || val}
                                    type="button"
                                    onClick={() => toggleTallaForColor(colorName, val)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1 border ${
                                      isAssigned
                                        ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs shadow-[#E31E24]/20'
                                        : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100/80 hover:border-neutral-300'
                                    }`}
                                  >
                                    {isAssigned && <Check size={11} className="stroke-[3]" />}
                                    <span>{val}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Tallas Asignadas y Control de Cantidad (Stock) */}
                        <div className="space-y-2">
                          <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">
                            Tallas y Cantidades en Existencia:
                          </span>

                          {assignedTallas.length === 0 ? (
                            <div className="p-3 text-center bg-amber-50/50 rounded-xl border border-dashed border-amber-200 text-amber-800 text-[11px] font-semibold">
                              Haz clic en las tallas arriba para agregarlas a este color.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                              {assignedTallas.map(tallaVal => {
                                const comboKey = makeComboKey(tallaVal, colorName);
                                const stockVal = comboStock[comboKey] ?? '0';

                                return (
                                  <div
                                    key={comboKey}
                                    className="bg-neutral-50/80 border border-neutral-200 rounded-xl p-2.5 flex items-center justify-between space-x-2 shadow-2xs hover:border-neutral-300 transition-all"
                                  >
                                    <div className="flex items-center space-x-1.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => toggleTallaForColor(colorName, tallaVal)}
                                        className="text-neutral-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
                                        title="Quitar esta talla"
                                      >
                                        <X size={13} />
                                      </button>
                                      <div className="truncate">
                                        <span className="text-xs font-black text-neutral-800 block truncate">
                                          Talla {tallaVal}
                                        </span>
                                        <span className="text-[9px] text-neutral-400 font-semibold">
                                          Cantidad
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex items-center space-x-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleDecrementStock(tallaVal, colorName)}
                                        className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer shadow-2xs"
                                        title="Reducir cantidad"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        min="0"
                                        value={stockVal}
                                        onChange={(e) => handleStockChange(tallaVal, colorName, e.target.value)}
                                        className="w-12 text-center py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-black text-[#E31E24] focus:outline-none focus:border-[#E31E24] shadow-2xs"
                                        placeholder="0"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleIncrementStock(tallaVal, colorName)}
                                        className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer shadow-2xs"
                                        title="Aumentar cantidad"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          {/* Footer de Acciones */}
          <div className="flex justify-end space-x-4 pt-4 border-t border-neutral-100">
            <Button 
              type="button" 
              onClick={onClose}
              variant="ghost"
              size="sm"
            >
              Cancelar
            </Button>
            <Button 
              type="submit" 
              variant="primary"
              size="md"
              disabled={isSubmitting || loadingInternal}
              className="flex items-center space-x-1.5 bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold"
            >
              {(isSubmitting || loadingInternal) ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Guardando Cambios...</span>
                </>
              ) : (
                <>
                  <Check size={15} />
                  <span>Actualizar Producto</span>
                </>
              )}
            </Button>
          </div>

        </form>
      </Modal>

      {/* MODAL CÁMARA NATIVO */}
      <Modal
        isOpen={fastCameraModal}
        onClose={() => setFastCameraModal(false)}
        size="full"
        maxWidth="max-w-full sm:max-w-xl"
        padded={false}
        header={null}
        footer={null}
        className="!bg-black !border-0 overflow-hidden !my-0 !h-full sm:!h-auto rounded-none sm:rounded-2xl"
        bodyClassName="!p-0 !bg-black overflow-hidden !h-full"
      >
        <div className="relative w-full h-full min-h-screen sm:min-h-[420px] sm:aspect-[4/3] bg-black overflow-hidden flex items-center justify-center shadow-2xl">
          {capturedSnapshot ? (
            <img
              src={capturedSnapshotUrl}
              alt="Snapshot Preview"
              className="w-full h-full object-cover rounded-none sm:rounded-2xl"
            />
          ) : (
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                facingMode: facingMode
              }}
              className="w-full h-full object-cover absolute inset-0"
            />
          )}

          {/* Barra Superior Flotante */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-20 pointer-events-auto">
            <div className="bg-black/70 backdrop-blur-md text-white text-xs font-black px-3 py-1.5 rounded-full border border-white/20 shadow-md flex items-center space-x-1.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${capturedSnapshot ? 'bg-amber-400' : 'bg-[#E31E24] animate-ping'}`} />
              <span className="uppercase tracking-wider">
                {capturedSnapshot ? `Revisando: ${photoSlots[fastSlotIndex]?.label}` : photoSlots[fastSlotIndex]?.label}
              </span>
              <span className="text-white/60 font-bold">({fastSlotIndex + 1}/4)</span>
            </div>

            <div className="flex items-center space-x-2">
              {!capturedSnapshot && (
                <button
                  type="button"
                  onClick={() => setFacingMode(prev => prev === 'environment' ? 'user' : 'environment')}
                  className="bg-black/70 hover:bg-black/90 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-xs font-bold border border-white/20 flex items-center space-x-1 transition-all cursor-pointer shadow-md"
                  title="Cambiar cámara"
                >
                  <SwitchCamera size={14} />
                  <span>{facingMode === 'environment' ? '📷 Trasera' : '🤳 Frontal'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFastCameraModal(false)}
                className="w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer shadow-md"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Barra Inferior */}
          <div className="absolute bottom-4 inset-x-3 flex items-center justify-center z-20 pointer-events-auto">
            {capturedSnapshot ? (
              <div className="flex items-center justify-between w-full max-w-md px-2 space-x-2">
                <button
                  type="button"
                  onClick={() => setCapturedSnapshot(null)}
                  className="px-4 py-2.5 bg-black/80 hover:bg-black text-white text-xs font-black rounded-2xl border border-white/30 backdrop-blur-md flex items-center space-x-1.5 shadow-xl transition-all cursor-pointer"
                >
                  <RotateCcw size={15} />
                  <span>Repetir</span>
                </button>

                <div className="flex items-center space-x-2">
                  {fastSlotIndex + 1 < photoSlots.length && (
                    <button
                      type="button"
                      onClick={confirmAndNextSlot}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-2xl shadow-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    >
                      <span>Siguiente ({photoSlots[fastSlotIndex + 1]?.label} →)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={confirmAndFinish}
                    className="px-4 py-2.5 bg-[#E31E24] hover:bg-red-700 text-white text-xs font-black rounded-2xl shadow-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                  >
                    <Check size={15} />
                    <span>Finalizar</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={takeSnapshot}
                className="group relative flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-95"
              >
                <div className="w-16 h-16 rounded-full border-4 border-white/90 bg-white/20 backdrop-blur-md flex items-center justify-center shadow-2xl group-hover:scale-105 transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#E31E24] group-hover:bg-red-700 flex items-center justify-center text-white shadow-inner">
                    <Camera size={22} className="text-white" />
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* MODAL CREAR NUEVO COLOR EN EL CATÁLOGO */}
      {showCreateColorModal && !isSamplingColor && (
        <Modal
          isOpen={showCreateColorModal && !isSamplingColor}
          onClose={() => {
            setShowCreateColorModal(false);
            setIsSamplingColor(false);
            setNewColorName('');
            setNewColorHex('#E31E24');
            setColorError(null);
          }}
          size="md"
          padded={false}
          lockScroll={false}
          overlayClassName="!bg-black/30 !backdrop-blur-none"
        >
          <div className="overflow-hidden rounded-3xl bg-white select-none">
            <div className="p-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/70">
              <div className="flex items-center space-x-3">
                <Palette size={22} className="text-[#E31E24] shrink-0" />
                <div>
                  <h3 className="font-black text-sm text-neutral-800 uppercase tracking-wide">
                    Registrar Nuevo Color
                  </h3>
                  <p className="text-[11px] text-neutral-400 font-semibold">
                    Personaliza el tono exacto y agrégalo al catálogo
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateColorModal(false)}
                className="w-8 h-8 rounded-full bg-white hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 flex items-center justify-center transition-all cursor-pointer border border-neutral-200/80 shadow-2xs"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveNewColor} className="p-6 space-y-5 text-xs font-semibold text-neutral-700">
              {colorError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold animate-fade-in flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span>{colorError}</span>
                </div>
              )}

              {/* Vista previa en tiempo real */}
              <div
                className="w-full h-24 rounded-2xl p-4 flex flex-col justify-between transition-all duration-300 relative overflow-hidden border border-black/10 shadow-lg"
                style={{
                  backgroundColor: newColorHex,
                  boxShadow: `0 10px 25px -5px ${newColorHex}40, 0 4px 6px -2px rgba(0, 0, 0, 0.05)`
                }}
              >
                <div className="flex items-center justify-between z-10">
                  <span
                    className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full backdrop-blur-md bg-black/20 border border-white/20"
                    style={{ color: getContrastTextColor(newColorHex) }}
                  >
                    Vista Previa
                  </span>
                  <span
                    className="font-mono text-xs font-black px-2.5 py-0.5 rounded-full backdrop-blur-md bg-black/20 border border-white/20 uppercase"
                    style={{ color: getContrastTextColor(newColorHex) }}
                  >
                    {newColorHex}
                  </span>
                </div>

                <div className="z-10">
                  <h4
                    className="text-base font-black tracking-wide truncate leading-tight drop-shadow-xs"
                    style={{ color: getContrastTextColor(newColorHex) }}
                  >
                    {newColorName.trim() || 'Nombre del Color'}
                  </h4>
                </div>
              </div>

              {/* Nombre del Color */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                  Nombre del Color *
                </label>
                <input
                  type="text"
                  required
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="ej. Palo de Rosa, Terracota, Verde Esmeralda"
                  className="w-full px-3.5 py-2.5 bg-neutral-50/50 border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] focus:bg-white text-xs font-bold text-neutral-800 transition-all shadow-2xs"
                />
              </div>

              {/* Tonos sugeridos */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                    Tonos Sugeridos de Moda / Alta Costura
                  </label>
                  <span className="text-[10px] text-neutral-400 font-semibold">Clic para asignar tono y nombre</span>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 p-3 bg-neutral-50/70 border border-neutral-200/80 rounded-2xl">
                  {PRESET_COLOR_SWATCHES.map((preset) => {
                    const isSelected = newColorHex?.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.nombre}
                        type="button"
                        onClick={() => {
                          setNewColorHex(preset.hex);
                          setNewColorName(preset.nombre);
                        }}
                        className={`group relative aspect-square rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                          isSelected
                            ? 'ring-2 ring-[#E31E24] ring-offset-2 scale-110 shadow-md'
                            : 'hover:scale-105 shadow-2xs hover:shadow-sm'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                        title={`${preset.nombre} (${preset.hex})`}
                      >
                        {isSelected && (
                          <Check
                            size={13}
                            className="stroke-[3]"
                            style={{ color: getContrastTextColor(preset.hex) }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ajuste manual y gotero */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                  Ajuste Manual de Tono Hexadecimal
                </label>
                
                <div className="flex items-center space-x-3 p-3 bg-neutral-50/70 border border-neutral-200/80 rounded-2xl">
                  <button
                    type="button"
                    onClick={handleOpenDropper}
                    className="relative w-11 h-11 rounded-xl cursor-pointer overflow-hidden border-2 border-white shadow-sm shrink-0 flex items-center justify-center group transition-transform hover:scale-105 active:scale-95"
                    title="Haz clic para activar el gotero"
                  >
                    <div
                      className="w-full h-full"
                      style={{ backgroundColor: newColorHex }}
                    />
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                      <Search size={15} />
                    </div>
                  </button>

                  <div className="flex-1 flex items-center bg-white border border-neutral-200 rounded-xl px-3.5 py-1.5 focus-within:border-[#E31E24] shadow-2xs">
                    <span className="text-neutral-400 font-mono font-bold mr-1">#</span>
                    <input
                      type="text"
                      value={newColorHex.replace('#', '')}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9A-Fa-f]/g, '').slice(0, 6);
                        const fullHex = `#${val}`;
                        setNewColorHex(fullHex);
                        if (val.length === 6) {
                          const detected = getColorNameFromHex(fullHex);
                          if (detected) setNewColorName(detected);
                        }
                      }}
                      placeholder="E31E24"
                      className="w-full bg-transparent focus:outline-none text-xs font-mono font-bold text-neutral-800 uppercase"
                    />
                    {typeof window !== 'undefined' && window.EyeDropper && (
                      <button
                        type="button"
                        onClick={handleOpenDropper}
                        className="p-1.5 text-neutral-400 hover:text-[#E31E24] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0 ml-1"
                        title="Activar gotero"
                      >
                        <Search size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Botones */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-neutral-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCreateColorModal(false)}
                  className="px-4 py-2"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={savingNewColor}
                  className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold px-5 py-2 rounded-xl shadow-md shadow-[#E31E24]/20"
                >
                  {savingNewColor ? 'Guardando...' : 'Crear y Seleccionar Color'}
                </Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* MODAL ZOOM DE FOTO */}
      {previewModalUrl && (
        <Modal
          isOpen={Boolean(previewModalUrl)}
          onClose={() => setPreviewModalUrl(null)}
          size="lg"
          title="Fotografía Ampliada"
        >
          <div className="flex items-center justify-center p-2 bg-neutral-950 rounded-2xl overflow-hidden">
            <img src={previewModalUrl} alt="Ampliación" className="max-h-[70vh] w-auto object-contain rounded-xl shadow-2xl" />
          </div>
        </Modal>
      )}
    </>
  );
};

export default ProductoEditModal;
