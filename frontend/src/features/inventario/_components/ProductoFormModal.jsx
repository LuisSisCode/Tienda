import React, { useState, useRef, useMemo, useEffect } from 'react';
import Webcam from 'react-webcam';
import { 
  Plus, X, Upload, CheckCircle2, Loader2, Camera, Trash2, Eye, RefreshCw, 
  Image as ImageIcon, FolderOpen, Sparkles, RotateCcw, ArrowRight, Zap, Check, SwitchCamera,
  Palette, Layers, Minus, Pipette, Search, Crosshair, ZoomIn, PackagePlus
} from 'lucide-react';
import Modal from '../../../shared/ui/Modal';
import Button from '../../../shared/ui/Button';
import BrandCombobox from './BrandCombobox';
import api from '../../../services/http/api';
import { compressImage, formatFileSize } from '../../../shared/utils/compressImage';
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

/**
 * Componente Tarjeta Individual de Fotografía (Sin estrellitas, contenedor visual limpio)
 */
const PhotoCardSlot = ({
  slot,
  compressing,
  onClickCard,
  setPreviewModalUrl,
  onFileDrop,
}) => {
  const { key, label, subtitle, required, isPrincipal, file, setFile } = slot;
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const handleDragOver = (e) => {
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
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      onFileDrop(droppedFile, setFile, key);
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
          : file
          ? 'border-0 bg-neutral-950 shadow-sm'
          : 'border-2 border-dashed border-neutral-200 bg-white hover:border-[#E31E24] hover:shadow-sm'
      }`}
    >
      {/* MODO CON FOTOGRAFÍA CARGADA */}
      {file ? (
        <div className="relative aspect-[16/11] w-full flex items-center justify-center bg-neutral-950 rounded-2xl overflow-hidden border-0 group cursor-pointer">
          {/* 1. Fotografía */}
          <img
            src={previewUrl}
            alt={label}
            onClick={() => setPreviewModalUrl(previewUrl)}
            className="w-full h-full object-contain rounded-2xl"
          />

          {/* 2. Iconos de Acción */}
          <div className="absolute inset-0 bg-neutral-950/60 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-all duration-200 flex items-center justify-center space-x-2.5 z-20">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setPreviewModalUrl(previewUrl); }}
              className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white text-neutral-800 border border-white/40 flex items-center justify-center shadow-md transition-transform hover:scale-110 cursor-pointer"
              title="Ver foto ampliada"
            >
              <Eye size={15} />
            </button>

            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onClickCard(key, setFile, label); }}
              className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md shadow-blue-600/30 transition-transform hover:scale-110 cursor-pointer"
              title="Cambiar fotografía"
            >
              <RotateCcw size={15} />
            </button>

            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setFile(null); }}
              className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-md shadow-rose-600/30 transition-transform hover:scale-110 cursor-pointer"
              title="Eliminar foto"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      ) : (
        /* MODO TARJETA VACÍA */
        <div
          onClick={() => onClickCard(key, setFile, label)}
          className="aspect-[16/11] w-full p-3 flex flex-col items-center justify-center text-center cursor-pointer transition-all relative select-none rounded-2xl"
        >
          {/* Indicador de arrastre */}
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
              {/* Icono con badge + */}
              <div className="relative mb-0.5">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-2xs ${
                  isPrincipal
                    ? 'bg-red-50 text-[#E31E24] border border-red-200/60'
                    : 'bg-neutral-100/80 text-neutral-500 group-hover:bg-neutral-200/70 border border-neutral-200/60'
                }`}>
                  <Camera size={20} />
                </div>
                <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#E31E24] text-white flex items-center justify-center text-[10px] font-black shadow-xs">
                  +
                </div>
              </div>

              {/* Nombre de la Posición */}
              <span className="text-xs font-black text-neutral-800 uppercase tracking-wide">
                {label}
              </span>

              {/* Texto explicativo */}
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

const ProductoFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  productForm,
  setProductForm,
  categories = [],
  subcategories = [],
  selectedCategory = null,
  selectedSubCategory = null,
  isCategoryLocked = false,
  brands = [],
  handleOpenCreateBrandModal,
  groupedSizes = {},
  selectedSizeType = '',
  setSelectedSizeType,
  selectedTallas = [],
  setSelectedTallas,
  colorCatalog = [],
  selectedColores = [],
  setSelectedColores,
  colorTallasMap = {},
  setColorTallasMap,
  onColorCreated = null,
  getActiveCombinations,
  disabledCombos = {},
  setDisabledCombos,
  comboStock = {},
  setComboStock,
  fotoFrente,
  setFotoFrente,
  fotoAtras,
  setFotoAtras,
  fotoCostado,
  setFotoCostado,
  fotoDetalle,
  setFotoDetalle,
  uploadProgress = null,
}) => {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_admin);

  const handlePositiveNumberKeyDown = (e) => {
    if (e.key === '-' || e.key === 'e' || e.key === 'E' || e.key === '+') {
      e.preventDefault();
    }
  };

  const handlePriceChange = (field, value) => {
    if (value === '') {
      setProductForm(prev => ({ ...prev, [field]: '' }));
      return;
    }
    const num = parseFloat(value);
    if (!isNaN(num) && num >= 0) {
      setProductForm(prev => ({ ...prev, [field]: value }));
    }
  };

  const activeCombos = getActiveCombinations ? getActiveCombinations() : [];

  const [localColorTallasMap, setLocalColorTallasMap] = useState({});
  const activeColorTallasMap = setColorTallasMap ? colorTallasMap : localColorTallasMap;
  const updateColorTallasMap = setColorTallasMap || setLocalColorTallasMap;

  // Estado para creación de nuevos colores inline
  const [extraColors, setExtraColors] = useState([]);
  const [showCreateColorModal, setShowCreateColorModal] = useState(false);
  const [isSamplingColor, setIsSamplingColor] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#E31E24');
  const [savingNewColor, setSavingNewColor] = useState(false);
  const [colorError, setColorError] = useState(null);
  const photosSectionRef = useRef(null);

  const handleOpenDropper = async () => {
    if (typeof window !== 'undefined' && window.EyeDropper) {
      try {
        setIsSamplingColor(true);
        // Retardo para que el modal se desmonte completamente antes de activar la lupa
        await new Promise(r => setTimeout(r, 120));
        const dropper = new window.EyeDropper();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          setNewColorHex(result.sRGBHex);
          const detected = getColorNameFromHex(result.sRGBHex);
          if (detected) {
            setNewColorName(detected);
          }
        }
      } catch (e) {
        // Cancelado con ESC o clic fuera
      } finally {
        setIsSamplingColor(false);
      }
    }
  };

  // Categoría activa de tallas seleccionada por cada tarjeta de color
  const [activeSizeTypePerColor, setActiveSizeTypePerColor] = useState({});

  const getActiveSizeTypeForColor = (colorName) => {
    return activeSizeTypePerColor[colorName] || selectedSizeType || Object.keys(groupedSizes)[0] || 'General';
  };

  const setActiveSizeTypeForColor = (colorName, type) => {
    setActiveSizeTypePerColor(prev => ({
      ...prev,
      [colorName]: type
    }));
  };

  const toggleColorSelection = (colorName) => {
    if (selectedColores.includes(colorName)) {
      if (setSelectedColores) {
        setSelectedColores(prev => prev.filter(c => c !== colorName));
      }
      updateColorTallasMap(prev => {
        const copy = { ...prev };
        delete copy[colorName];
        return copy;
      });
      // Sincronizar selectedTallas
      const allTallasSet = new Set();
      Object.entries(activeColorTallasMap).forEach(([col, tallasList]) => {
        if (col !== colorName && (tallasList || []).length > 0) {
          tallasList.forEach(t => allTallasSet.add(t));
        }
      });
      if (setSelectedTallas) {
        setSelectedTallas(Array.from(allTallasSet));
      }
    } else {
      if (setSelectedColores) {
        setSelectedColores(prev => [...prev, colorName]);
      }
      updateColorTallasMap(prev => ({
        ...prev,
        [colorName]: prev[colorName] || []
      }));
    }
  };

  const toggleTallaForColor = (colorName, tallaVal) => {
    const currentTallas = activeColorTallasMap[colorName] || [];
    const isSelected = currentTallas.includes(tallaVal);
    const nextTallas = isSelected
      ? currentTallas.filter(t => t !== tallaVal)
      : [...currentTallas, tallaVal];

    updateColorTallasMap(prev => ({
      ...prev,
      [colorName]: nextTallas
    }));

    const comboKey = `${tallaVal}_${colorName}`;
    if (!isSelected) {
      if (setComboStock) {
        setComboStock(prev => {
          if (prev[comboKey] !== undefined && prev[comboKey] !== '') return prev;
          return {
            ...prev,
            [comboKey]: '1'
          };
        });
      }
    }

    const allTallasSet = new Set();
    Object.entries({ ...activeColorTallasMap, [colorName]: nextTallas }).forEach(([col, tallasList]) => {
      if (selectedColores.includes(col) || col === colorName) {
        (tallasList || []).forEach(t => allTallasSet.add(t));
      }
    });
    if (setSelectedTallas) {
      setSelectedTallas(Array.from(allTallasSet));
    }
  };

  const handleStockChange = (comboKey, value) => {
    if (productForm.tipo_manejo === 'pieza_unica') return;
    if (value === '') {
      if (setComboStock) {
        setComboStock(prev => ({ ...prev, [comboKey]: '' }));
      }
      return;
    }
    const valInt = parseInt(value, 10);
    if (!isNaN(valInt) && valInt >= 0) {
      if (setComboStock) {
        setComboStock(prev => ({
          ...prev,
          [comboKey]: String(valInt)
        }));
      }
    }
  };

  const handleIncrementStock = (comboKey) => {
    if (productForm.tipo_manejo === 'pieza_unica') return;
    if (setComboStock) {
      setComboStock(prev => {
        const current = parseInt(prev[comboKey] ?? '1', 10) || 0;
        return {
          ...prev,
          [comboKey]: String(current + 1)
        };
      });
    }
  };

  const handleDecrementStock = (comboKey) => {
    if (productForm.tipo_manejo === 'pieza_unica') return;
    if (setComboStock) {
      setComboStock(prev => {
        const current = parseInt(prev[comboKey] ?? '1', 10) || 0;
        if (current <= 0) return prev;
        return {
          ...prev,
          [comboKey]: String(current - 1)
        };
      });
    }
  };

  const getColorSubtotal = (colorName) => {
    const tallasForColor = activeColorTallasMap[colorName] || [];
    if (productForm.tipo_manejo === 'pieza_unica') {
      return tallasForColor.length > 0 ? tallasForColor.length : 1;
    }
    if (tallasForColor.length === 0) {
      const key = `Única_${colorName}`;
      return parseInt(comboStock[key] ?? '0') || 0;
    }
    return tallasForColor.reduce((sum, tallaVal) => {
      const key = `${tallaVal}_${colorName}`;
      return sum + (parseInt(comboStock[key] ?? '0') || 0);
    }, 0);
  };

  const totalCalculatedStock = useMemo(() => {
    if (selectedColores.length === 0) {
      return parseInt(productForm.inicial_stock || '1') || 1;
    }
    return selectedColores.reduce((total, colorName) => total + getColorSubtotal(colorName), 0);
  }, [selectedColores, activeColorTallasMap, comboStock, productForm.tipo_manejo, productForm.inicial_stock]);

  const [busquedaColor, setBusquedaColor] = useState('');
  const [selectedColorFamily, setSelectedColorFamily] = useState('Todos');
  const [mainCategoriesList, setMainCategoriesList] = useState(categories || []);
  const [subCategoriesList, setSubCategoriesList] = useState(subcategories || []);
  const [userSelectedMainCatId, setUserSelectedMainCatId] = useState(null);

  // Sincronizar catálogos con props del padre
  useEffect(() => {
    if (categories && categories.length > 0) setMainCategoriesList(categories);
  }, [categories]);

  useEffect(() => {
    if (subcategories && subcategories.length > 0) setSubCategoriesList(subcategories);
  }, [subcategories]);

  // Cargar inventarios y subcategorías globales al abrir el modal (segundo plano)
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    Promise.all([
      api.inventario.inventarios.listar({ activo: 'all' }),
      api.inventario.categorias.listar({ per_page: 500, activo: 'all' })
    ])
      .then(([resMain, resSubs]) => {
        if (!isMounted) return;
        const mainList = resMain.data?.data || resMain.data || [];
        const subsList = resSubs.data?.data || resSubs.data || [];
        if (mainList.length > 0) setMainCategoriesList(mainList);
        if (subsList.length > 0) setSubCategoriesList(subsList);
      })
      .catch(err => console.error("Error al cargar categorías globales:", err));

    return () => { isMounted = false; };
  }, [isOpen]);

  // Resetear selección manual del usuario al abrir modal
  useEffect(() => {
    if (isOpen) {
      setUserSelectedMainCatId(null);
    }
  }, [isOpen]);

  // Resolver Categoría Principal activa (prioridad: selectedCategory -> selectedSubCategory.inventario -> id_categoria)
  const activeMainCatObj = useMemo(() => {
    if (selectedCategory) return selectedCategory;
    if (selectedSubCategory?.inventario) return selectedSubCategory.inventario;
    
    const targetSubId = productForm?.id_categoria;
    if (targetSubId) {
      const allSubs = subCategoriesList.length > 0 ? subCategoriesList : subcategories;
      const foundSub = allSubs.find(s => 
        String(s.id_categoria ?? s.id) === String(targetSubId) ||
        String(s.slug ?? '') === String(targetSubId)
      );
      if (foundSub) {
        const parentId = foundSub.id_inventario ?? foundSub.inventario_id;
        const foundMain = mainCategoriesList.find(m => String(m.id_inventario ?? m.id) === String(parentId));
        if (foundMain) return foundMain;
      }
    }

    if (mainCategoriesList.length > 0) return mainCategoriesList[0];
    return null;
  }, [selectedCategory, selectedSubCategory, productForm?.id_categoria, mainCategoriesList, subCategoriesList, subcategories]);

  const activeMainCatId = userSelectedMainCatId || (activeMainCatObj ? String(activeMainCatObj.id_inventario ?? activeMainCatObj.id) : '');

  // Subcategorías disponibles asociadas estrictamente a la categoría principal activa
  const filteredSubcategories = useMemo(() => {
    const allSubs = subCategoriesList.length > 0 ? subCategoriesList : subcategories;
    if (!activeMainCatId) return allSubs;
    return allSubs.filter(sub => {
      const parentId = sub.id_inventario ?? sub.inventario_id ?? sub.inventario?.id_inventario ?? sub.inventario?.id;
      return String(parentId) === String(activeMainCatId);
    });
  }, [subCategoriesList, subcategories, activeMainCatId]);

  // Auto-seleccionar y convertir subcategoría activa (soporta ID numérico, slug y nombre)
  useEffect(() => {
    if (!isOpen) return;

    const allSubs = filteredSubcategories.length > 0 ? filteredSubcategories : (subCategoriesList.length > 0 ? subCategoriesList : subcategories);
    if (allSubs.length === 0) return;

    const currentSubId = String(productForm?.id_categoria || '');
    const isCurrentSubValid = allSubs.some(s => String(s.id_categoria ?? s.id) === currentSubId);

    // Si la subcategoría actualmente seleccionada por el usuario es válida en la categoría principal activa, respetarla
    if (isCurrentSubValid) {
      return;
    }

    const targetSub = selectedSubCategory 
      ? (selectedSubCategory.id_categoria ?? selectedSubCategory.id ?? selectedSubCategory.slug)
      : (productForm?.id_categoria);

    if (targetSub) {
      const matchedSub = allSubs.find(s => 
        String(s.id_categoria ?? s.id) === String(targetSub) ||
        String(s.slug ?? '') === String(targetSub) ||
        String(s.nombre ?? '').toLowerCase() === String(targetSub).toLowerCase()
      );

      if (matchedSub) {
        const realSubId = String(matchedSub.id_categoria ?? matchedSub.id);
        if (String(productForm?.id_categoria) !== realSubId) {
          setProductForm(prev => ({ ...prev, id_categoria: realSubId }));
        }
        return;
      }
    }

    if (allSubs.length > 0) {
      const firstValidId = String(allSubs[0].id_categoria ?? allSubs[0].id);
      setProductForm(prev => ({
        ...prev,
        id_categoria: firstValidId
      }));
    }
  }, [isOpen, selectedSubCategory, filteredSubcategories, subCategoriesList, subcategories]);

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

  const allColorsList = useMemo(() => {
    const combined = [...(colorCatalog || []), ...extraColors];
    const seen = new Set();
    return combined.filter(c => {
      const key = c.nombre?.toLowerCase()?.trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [colorCatalog, extraColors]);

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

      if (onColorCreated) {
        onColorCreated(createdColor);
      }

      // Seleccionar automáticamente el color creado y abrir su tarjeta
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

  const [compressing, setCompressing] = useState({
    frente: false,
    atras: false,
    costado: false,
    detalle: false,
  });

  // Modal para vista ampliada de imágenes
  const [previewModalUrl, setPreviewModalUrl] = useState(null);

  // Modo Global de Carga Seleccionado por defecto: camara_movil (Abre la app de cámara oficial del teléfono)
  const [selectedUploadMode, setSelectedUploadMode] = useState('camara_movil');

  // Referencia oculta para input de archivo global
  const fileInputRef = useRef(null);
  const cameraMobileInputRef = useRef(null);
  const [activeSlotTarget, setActiveSlotTarget] = useState(null);

  // Modo Fotos Rápidas en Secuencia con Cámara Web / Cámara
  const [fastCameraModal, setFastCameraModal] = useState(false);
  const [fastSlotIndex, setFastSlotIndex] = useState(0);
  const [capturedSnapshot, setCapturedSnapshot] = useState(null);
  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = useState(null);
  const fastVideoRef = useRef(null);
  const fastStreamRef = useRef(null);

  useEffect(() => {
    if (!capturedSnapshot) {
      setCapturedSnapshotUrl(null);
      return;
    }
    const url = URL.createObjectURL(capturedSnapshot);
    setCapturedSnapshotUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [capturedSnapshot]);

  // Definición de las 4 tarjetas de fotografías
  const photoSlots = useMemo(() => [
    {
      key: 'frente',
      label: 'Frente',
      subtitle: 'Imagen Principal',
      required: true,
      isPrincipal: true,
      file: fotoFrente,
      setFile: setFotoFrente,
    },
    {
      key: 'atras',
      label: 'Atrás',
      subtitle: 'Foto Posterior',
      required: false,
      isPrincipal: false,
      file: fotoAtras,
      setFile: setFotoAtras,
    },
    {
      key: 'costado',
      label: 'Costado',
      subtitle: 'Foto Lateral',
      required: false,
      isPrincipal: false,
      file: fotoCostado,
      setFile: setFotoCostado,
    },
    {
      key: 'detalle',
      label: 'Detalle',
      subtitle: 'Acercamiento',
      required: false,
      isPrincipal: false,
      file: fotoDetalle,
      setFile: setFotoDetalle,
    },
  ], [fotoFrente, setFotoFrente, fotoAtras, setFotoAtras, fotoCostado, setFotoCostado, fotoDetalle, setFotoDetalle]);

  const photoCount = photoSlots.filter(s => !!s.file).length;

  const MAX_FILE_SIZE_MB = 15;

  const processSelectedFile = async (rawFile, setFileState, key) => {
    if (!rawFile) return;

    if (!rawFile.type.startsWith('image/')) {
      alert("Por favor seleccione un archivo de imagen válido (JPG, PNG, WEBP, HEIC).");
      return;
    }

    if (rawFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      alert(`La imagen seleccionada supera el tamaño máximo permitido (${MAX_FILE_SIZE_MB}MB). Seleccione una imagen más pequeña.`);
      return;
    }

    setCompressing(prev => ({ ...prev, [key]: true }));
    try {
      const compressed = await compressImage(rawFile, {
        maxWidthOrHeight: 1200,
        quality: 0.8,
        fileType: 'image/webp'
      });
      setFileState(compressed);
    } catch (err) {
      console.error("Fallo al comprimir imagen en el cliente:", err);
      setFileState(rawFile);
    } finally {
      setCompressing(prev => ({ ...prev, [key]: false }));
    }
  };

  // Manejo de clic en tarjeta según el modo global configurado
  const handleCardClick = (slotKey, setFileState, slotLabel) => {
    setActiveSlotTarget({ key: slotKey, setFileState, label: slotLabel });

    if (selectedUploadMode === 'galeria') {
      if (fileInputRef.current) {
        fileInputRef.current.click();
      }
    } else if (selectedUploadMode === 'camara_movil') {
      if (cameraMobileInputRef.current) {
        cameraMobileInputRef.current.click();
      }
    } else if (selectedUploadMode === 'webcam') {
      // Iniciar secuencia rápida con cámara web comenzando en este slot
      const index = photoSlots.findIndex(s => s.key === slotKey);
      startFastCameraSequence(index >= 0 ? index : 0);
    }
  };

  const handleFileInputChange = (e) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (rawFile && activeSlotTarget) {
      processSelectedFile(rawFile, activeSlotTarget.setFileState, activeSlotTarget.key);
    }
  };

  // Ref y estado de react-webcam con soporte de cámara trasera / frontal
  const webcamRef = useRef(null);
  const [facingMode, setFacingMode] = useState('environment');

  const toggleCameraFacingMode = () => {
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'));
  };

  // ── MODO FOTOS CON REACT-WEBCAM ──
  const startFastCameraSequence = (startIndex = 0) => {
    setFastSlotIndex(startIndex);
    setFastCameraModal(true);
  };

  const stopFastCameraSequence = () => {
    setFastCameraModal(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopFastCameraSequence();
    }
  }, [isOpen]);

  // Helper síncrono para convertir dataURL (base64) a objeto File
  const dataURLtoFile = (dataurl, filename) => {
    try {
      const arr = dataurl.split(',');
      const mime = arr[0].match(/:(.*?);/)[1];
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new File([u8arr], filename, { type: mime });
    } catch (e) {
      console.error("Error convirtiendo dataURL:", e);
      return null;
    }
  };

  // PASO 1: Disparar y capturar congelado de foto
  const takeSnapshot = () => {
    if (!webcamRef.current) return;
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return;

    const currentSlot = photoSlots[fastSlotIndex];
    const fileObj = dataURLtoFile(imageSrc, `foto_${currentSlot.key}_${Date.now()}.jpg`);
    if (fileObj) {
      setCapturedSnapshot(fileObj);
    }
  };

  // PASO 2A: Descartar foto tomada y volver a la cámara en vivo
  const retakeSnapshot = () => {
    setCapturedSnapshot(null);
  };

  // PASO 2B: Confirmar foto tomada, guardar en la tarjeta y avanzar a la siguiente posición
  const confirmAndNextSlot = () => {
    if (!capturedSnapshot) return;
    const currentSlot = photoSlots[fastSlotIndex];
    
    // Guardar foto en la tarjeta actual en segundo plano
    processSelectedFile(capturedSnapshot, currentSlot.setFile, currentSlot.key);

    setCapturedSnapshot(null);

    if (fastSlotIndex + 1 < photoSlots.length) {
      setFastSlotIndex(prev => prev + 1);
    } else {
      stopFastCameraSequence();
    }
  };

  // PASO 2C: Confirmar foto tomada, guardar y cerrar la cámara (Finalizar)
  const confirmAndFinish = () => {
    if (!capturedSnapshot) return;
    const currentSlot = photoSlots[fastSlotIndex];
    
    processSelectedFile(capturedSnapshot, currentSlot.setFile, currentSlot.key);
    stopFastCameraSequence();
  };

  return (
    <>
      {/* Input de Galería Oculto */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Input de Cámara Móvil Oculto */}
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
            <PackagePlus size={24} className="text-[#E31E24] shrink-0" />
            <div>
              <h3 className="font-black text-base text-neutral-800 uppercase tracking-wide">
                Nuevo Producto
              </h3>
              <p className="text-[10px] text-neutral-400 font-bold">Ingrese las características principales, marca, fotos e inventario</p>
            </div>
          </div>
        }
      >
        <form onSubmit={onSubmit} className="space-y-5 text-xs font-semibold text-neutral-700">
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            
            {/* COLUMN 1: CATEGORIZACIÓN, IDENTIFICACIÓN Y PRECIOS (OBLIGATORIOS PRIMERO) */}
            <div className="space-y-4">
              
              {/* 1. CLASIFICACIÓN & IDENTIFICACIÓN */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">1. Identificación y Categoría</span>
                  <span className="text-[9px] font-black text-[#E31E24] bg-red-50 px-2 py-0.5 rounded-md border border-red-200/50">Campos Obligatorios *</span>
                </div>
                
                {/* 1.1 Categoría Principal & Subcategoría (Primero porque define el tipo de prenda) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider h-4 block leading-4 truncate">
                      Categoría Principal *
                    </label>
                    <select
                      value={activeMainCatId}
                      onChange={(e) => {
                        const mainId = e.target.value;
                        setUserSelectedMainCatId(mainId);
                        if (!mainId) {
                          setProductForm(prev => ({ ...prev, id_categoria: '' }));
                          return;
                        }
                        const allSubs = subCategoriesList.length > 0 ? subCategoriesList : subcategories;
                        const subs = allSubs.filter(sub => {
                          const parentId = sub.id_inventario ?? sub.inventario_id ?? sub.inventario?.id_inventario ?? sub.inventario?.id;
                          return String(parentId) === String(mainId);
                        });
                        if (subs.length > 0) {
                          setProductForm(prev => ({ ...prev, id_categoria: String(subs[0].id_categoria ?? subs[0].id) }));
                        } else {
                          setProductForm(prev => ({ ...prev, id_categoria: '' }));
                        }
                      }}
                      disabled={isCategoryLocked}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold transition-all focus:outline-none ${
                        isCategoryLocked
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

                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider h-4 block leading-4 truncate">
                      Subcategoría *
                    </label>
                    <select
                      value={productForm.id_categoria}
                      onChange={(e) => setProductForm(prev => ({ ...prev, id_categoria: e.target.value }))}
                      disabled={!activeMainCatId && mainCategoriesList.length > 0}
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

                {/* 1.2 Nombre del Producto */}
                <div className="flex flex-col space-y-1">
                  <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Nombre del Producto *</label>
                  <input
                    type="text"
                    value={productForm.nombre_p}
                    onChange={(e) => setProductForm(prev => ({ ...prev, nombre_p: e.target.value }))}
                    required
                    className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                    placeholder="ej. Velo Catedral Bordado, Tiara Vintage"
                  />
                </div>

                {/* 1.3 Marca / Colección */}
                <div className="flex flex-col space-y-1">
                  <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider h-4 block leading-4 truncate">
                    Marca / Colección (Opcional)
                  </label>
                  <BrandCombobox
                    brands={brands}
                    selectedBrandId={productForm.id_marca}
                    onSelectBrand={(id) => setProductForm(prev => ({ ...prev, id_marca: id }))}
                    onOpenCreateModal={(initialName, cb) => handleOpenCreateBrandModal(initialName, cb || ((id) => setProductForm(prev => ({ ...prev, id_marca: id }))))}
                  />
                </div>
              </div>

              {/* 2. MODALIDAD & PRECIOS (OBLIGATORIOS) */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-3">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">2. Modalidad de Negocio & Precios</span>

                {/* Tipo de Manejo de Inventario */}
                {/* Tipo de Manejo de Inventario & Permite Alquiler */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block">Tipo de Inventario *</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setProductForm(prev => ({ 
                          ...prev, 
                          tipo_manejo: 'stock', 
                        }))}
                        className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer truncate ${
                          productForm.tipo_manejo === 'stock'
                            ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        Stock Variado
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductForm(prev => ({ 
                          ...prev, 
                          tipo_manejo: 'pieza_unica', 
                        }))}
                        className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer truncate ${
                          productForm.tipo_manejo === 'pieza_unica'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        P. Única
                      </button>
                    </div>
                  </div>

                  {/* Toggle Permite Alquiler (Disponible para Stock Variado y P. Única) */}
                  <div className="space-y-1 animate-fade-in">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block">¿Permite Alquiler? *</label>
                    <button
                      type="button"
                      onClick={() => setProductForm(prev => ({ 
                        ...prev, 
                        permite_alquiler: !prev.permite_alquiler,
                        precio_alquiler_base: prev.permite_alquiler ? '' : prev.precio_alquiler_base
                      }))}
                      className={`w-full py-2 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center space-x-2 ${
                        productForm.permite_alquiler
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                      }`}
                    >
                      <CheckCircle2 size={14} className={productForm.permite_alquiler ? 'opacity-100' : 'opacity-30'} />
                      <span className="truncate">{productForm.permite_alquiler ? 'Sí, para Alquiler' : 'No, Solo Venta'}</span>
                    </button>
                  </div>
                </div>

                {/* Stock Mínimo de Alerta (Solo si tipo_manejo === 'stock') */}
                {productForm.tipo_manejo === 'stock' && (
                  <div className="flex flex-col space-y-1 animate-fade-in">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Stock Mínimo de Alerta *</label>
                    <input
                      type="number"
                      min="0"
                      onKeyDown={handlePositiveNumberKeyDown}
                      value={productForm.stock_minimo !== undefined && productForm.stock_minimo !== null ? productForm.stock_minimo : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || (!isNaN(val) && parseInt(val, 10) >= 0)) {
                          setProductForm(prev => ({ ...prev, stock_minimo: val }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                      placeholder="ej. 2"
                    />
                  </div>
                )}

                {/* Precios (Compra y Venta) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Precio Compra (Bs) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      onKeyDown={handlePositiveNumberKeyDown}
                      value={productForm.precio_compra}
                      onChange={(e) => handlePriceChange('precio_compra', e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                      placeholder="Costo de inversión (Capital)"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Precio Venta (Bs) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      onKeyDown={handlePositiveNumberKeyDown}
                      value={productForm.precio_venta_base}
                      onChange={(e) => handlePriceChange('precio_venta_base', e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold"
                      placeholder="Precio de catálogo"
                    />
                  </div>
                </div>

                {/* Precio Alquiler Base (Si permite alquiler, tanto para Stock Variado como Pieza Única) */}
                {productForm.permite_alquiler && (
                  <div className="flex flex-col space-y-1 animate-fade-in pt-1 border-t border-neutral-100">
                    <label className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Precio Alquiler Base (Bs) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      onKeyDown={handlePositiveNumberKeyDown}
                      value={productForm.precio_alquiler_base}
                      onChange={(e) => handlePriceChange('precio_alquiler_base', e.target.value)}
                      required={productForm.permite_alquiler}
                      className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-200 rounded-xl focus:outline-none focus:border-emerald-600 text-xs font-bold text-emerald-900"
                      placeholder="Precio de renta por evento"
                    />
                  </div>
                )}
              </div>

            </div>

            {/* COLUMN 2: MULTIMEDIA (FOTOS) Y DETALLES DESCRIPTIVOS */}
            <div className="space-y-4">
              
              {/* 3. MÓDULO FOTOGRAFÍAS */}
              <div ref={photosSectionRef} className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-2.5">
                {/* Header de Fotografías */}
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-xs font-black text-neutral-800 uppercase tracking-wide">
                      3. Fotografías del Producto
                    </h4>
                    <p className="text-[10px] text-neutral-400 font-bold mt-0.5">
                      Frontal obligatoria · Compresión WebP
                    </p>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-black text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded-lg">
                      {photoCount}/4
                    </span>

                    {/* Selector de Modo Compacto */}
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
                  </div>
                </div>

                {/* Cuadrícula de 4 Fotos Grandes en 2x2 */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {photoSlots.map(slot => (
                    <PhotoCardSlot
                      key={slot.key}
                      slot={slot}
                      compressing={compressing[slot.key]}
                      onClickCard={handleCardClick}
                      setPreviewModalUrl={setPreviewModalUrl}
                      onFileDrop={processSelectedFile}
                    />
                  ))}
                </div>
              </div>

              {/* 4. DESCRIPCIÓN & DETALLES ADICIONALES */}
              <div className="bg-neutral-50/60 p-4 rounded-2xl border border-neutral-100 space-y-2">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block">4. Descripción & Notas Adicionales</span>
                <textarea
                  rows={3}
                  value={productForm.descripcion}
                  onChange={(e) => setProductForm(prev => ({ ...prev, descripcion: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] text-xs font-semibold resize-none"
                  placeholder="Detalles sobre telas, pedrería, cuidados o notas internas del producto..."
                />
              </div>

            </div>

          </div>

          {/* ── SECCIÓN COMPLETA: REGISTRO DE COLORES Y TALLAS POR TARJETAS ── */}
          <div className="bg-neutral-50/80 rounded-3xl p-5 border border-neutral-200/80 space-y-5 shadow-xs">
            
            {/* Header General de Variantes */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200/70">
              <div className="flex items-center space-x-2.5">
                <Palette size={20} className="text-[#E31E24] shrink-0" />
                <div>
                  <h4 className="text-xs font-black text-neutral-900 uppercase tracking-wider">
                    Variantes por Color y Talla (Inventario Inicial)
                  </h4>
                  <p className="text-[10px] text-neutral-500 font-semibold">
                    Registra primero el color, añade sus tallas con sus existencias y repite para cada color.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs font-black text-[#E31E24] bg-red-50 px-3.5 py-1.5 rounded-xl border border-red-200/60 shadow-2xs">
                  Total Stock Inicial: {productForm.tipo_manejo === 'pieza_unica' ? (selectedColores.length > 0 ? totalCalculatedStock : 1) : totalCalculatedStock} u.
                </span>
              </div>
            </div>

            {/* PASO 1: SELECCIONAR / AGREGAR COLORES */}
            <div className="bg-white p-4 rounded-2xl border border-neutral-200/90 space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-[#E31E24]" />
                  <label className="text-[11px] font-black text-neutral-800 uppercase tracking-wider">
                    1. Catálogo de Colores ({selectedColores.length} agregados)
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
                      if (photosSectionRef.current) {
                        photosSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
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
                        if (setSelectedColores) setSelectedColores([]);
                        updateColorTallasMap({});
                        if (setSelectedTallas) setSelectedTallas([]);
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

            {/* PASO 2: TARJETAS INDIVIDUALES POR CADA COLOR AGREGADO */}
            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-[#E31E24]" />
                <label className="text-[11px] font-black text-neutral-800 uppercase tracking-wider">
                  2. Tarjetas de Tallas y Cantidades por Color
                </label>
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
                    const assignedTallas = activeColorTallasMap[colorName] || [];
                    const currentSizeType = getActiveSizeTypeForColor(colorName);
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
                                  onClick={() => setActiveSizeTypeForColor(colorName, type)}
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
                                const comboKey = `${tallaVal}_${colorName}`;
                                const stockVal = comboStock[comboKey] ?? '1';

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
                                          Cant. inicial
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex items-center space-x-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleDecrementStock(comboKey)}
                                        className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer shadow-2xs"
                                        title="Reducir cantidad"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        min="0"
                                        onKeyDown={handlePositiveNumberKeyDown}
                                        value={stockVal}
                                        onChange={(e) => handleStockChange(comboKey, e.target.value)}
                                        className="w-12 text-center py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-black text-[#E31E24] focus:outline-none focus:border-[#E31E24] shadow-2xs"
                                        placeholder="0"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleIncrementStock(comboKey)}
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

          {/* Barra de Progreso Real de Carga / Upload Progress Bar */}
          {uploadProgress !== null && uploadProgress !== undefined && uploadProgress > 0 && (
            <div className="bg-neutral-900 text-white p-4 rounded-2xl space-y-2 shadow-lg animate-fade-in border border-neutral-800">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="flex items-center space-x-2">
                  <Loader2 size={15} className="animate-spin text-[#E31E24]" />
                  <span>
                    {uploadProgress < 100 
                      ? "Subiendo producto y fotografías a la nube..." 
                      : "Optimizando imágenes y guardando inventario..."}
                  </span>
                </span>
                <span className="text-[#E31E24] font-black text-sm">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden p-0.5 border border-white/10">
                <div 
                  className="h-full bg-gradient-to-r from-[#E31E24] to-rose-500 rounded-full transition-all duration-300 shadow-sm" 
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions Footer */}
          <div className="flex justify-end space-x-4 pt-4 border-t border-neutral-100">
            <Button 
              type="button" 
              onClick={onClose}
              variant="ghost"
              size="sm"
              disabled={uploadProgress > 0}
            >
              Cancelar
            </Button>
            <Button 
              type="submit" 
              variant="primary"
              size="md"
              disabled={uploadProgress > 0}
            >
              {uploadProgress > 0 ? (
                <div className="flex items-center space-x-2">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Guardando...</span>
                </div>
              ) : (
                "Guardar Producto"
              )}
            </Button>
          </div>

        </form>
      </Modal>

      {/* ── MODAL CÁMARA NATIVO (PANTALLA COMPLETA 100% EN MÓVILES) ── */}
      <Modal
        isOpen={fastCameraModal}
        onClose={stopFastCameraSequence}
        size="full"
        maxWidth="max-w-full sm:max-w-xl"
        padded={false}
        header={null}
        footer={null}
        className="!bg-black !border-0 overflow-hidden !my-0 !h-full sm:!h-auto rounded-none sm:rounded-2xl"
        bodyClassName="!p-0 !bg-black overflow-hidden !h-full"
      >
        <div className="relative w-full h-full min-h-screen sm:min-h-[420px] sm:aspect-[4/3] bg-black overflow-hidden flex items-center justify-center shadow-2xl">
          {/* PASO 1: STREAM DE CÁMARA EN VIVO / PASO 2: VISTA PREVIA DE FOTO TOMADA */}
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

          {/* 1. BARRA SUPERIOR FLOTANTE SOBRE EL VISOR */}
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
                  onClick={toggleCameraFacingMode}
                  className="bg-black/70 hover:bg-black/90 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-xs font-bold border border-white/20 flex items-center space-x-1 transition-all cursor-pointer shadow-md"
                  title="Cambiar entre cámara trasera y frontal"
                >
                  <SwitchCamera size={14} />
                  <span>{facingMode === 'environment' ? '📷 Trasera' : '🤳 Frontal'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={stopFastCameraSequence}
                className="w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer shadow-md"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* 2. BARRA DE ACCIONES INFERIOR EMBEBIDA */}
          <div className="absolute bottom-4 inset-x-3 flex items-center justify-center z-20 pointer-events-auto">
            {capturedSnapshot ? (
              /* PASO 2: BOTONES TRAS TOMAR LA FOTO (REPETIR / SIGUIENTE / FINALIZAR) */
              <div className="flex items-center justify-between w-full max-w-md px-2 space-x-2">
                {/* Botón 1: Repetir foto */}
                <button
                  type="button"
                  onClick={retakeSnapshot}
                  className="px-4 py-2.5 bg-black/80 hover:bg-black text-white text-xs font-black rounded-2xl border border-white/30 backdrop-blur-md flex items-center space-x-1.5 shadow-xl transition-all cursor-pointer"
                >
                  <RotateCcw size={15} />
                  <span>Repetir</span>
                </button>

                <div className="flex items-center space-x-2">
                  {/* Botón 2: Siguiente Posición (Si no es la última) */}
                  {fastSlotIndex + 1 < photoSlots.length && (
                    <button
                      type="button"
                      onClick={confirmAndNextSlot}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-2xl shadow-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    >
                      <span>Siguiente ({photoSlots[fastSlotIndex + 1]?.label} →)</span>
                    </button>
                  )}

                  {/* Botón 3: Finalizar (Subir solo hasta esta foto) */}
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
              /* PASO 1: BOTÓN DE DISPARO (TOMAR FOTO) */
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

      {/* ── MODAL CREAR NUEVO COLOR EN EL CATÁLOGO (REDISEÑADO PREMIUM) ── */}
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
          {/* Header */}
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

            {/* 1. VISTA PREVIA VISUAL EN TIEMPO REAL */}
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

              <div className="absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-white/15 blur-xl pointer-events-none" />
            </div>

            {/* 2. NOMBRE DEL COLOR */}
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

            {/* 3. PALETA DE TONOS TENDENCIA / PRESETS RÁPIDOS */}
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

            {/* 4. SELECTOR MANUAL Y CÓDIGO HEXADECIMAL */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                Ajuste Manual de Tono Hexadecimal
              </label>
              
              <div className="flex items-center space-x-3 p-3 bg-neutral-50/70 border border-neutral-200/80 rounded-2xl">
                {/* Cuadro de color: al hacer clic activa la lupa y oculta el formulario para ver las fotos */}
                <button
                  type="button"
                  onClick={handleOpenDropper}
                  className="relative w-11 h-11 rounded-xl cursor-pointer overflow-hidden border-2 border-white shadow-sm shrink-0 flex items-center justify-center group transition-transform hover:scale-105 active:scale-95"
                  title="Haz clic para activar la lupa y sacar el color de las fotos"
                >
                  <div
                    className="w-full h-full"
                    style={{ backgroundColor: newColorHex }}
                  />
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                    <Search size={15} />
                  </div>
                </button>

                {/* Input de código HEX con la Lupita integrada adentro a la derecha */}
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
                      title="Activar lupa y ocultar formulario para sacar el color de las fotos"
                    >
                      <Search size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 5. FOOTER CON BOTONES DE ACCIÓN */}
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
    </>
  );
};

export default ProductoFormModal;
