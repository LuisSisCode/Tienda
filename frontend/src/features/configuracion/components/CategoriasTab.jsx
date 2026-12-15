import React, { useState, useEffect } from 'react';
import Button from '../../../shared/ui/Button';
import Input from '../../../shared/ui/Input';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';
import { Plus, Edit3, Trash2, X, ChevronDown, ChevronUp, UploadCloud, Shirt, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import ConfirmDialog from '../../../shared/ui/ConfirmDialog';
import Modal from '../../../shared/ui/Modal';
import { compressImage, formatFileSize } from '../../../shared/utils/compressImage';
import { invalidateCatalogCache } from '../../../services/modules/inventario.service';

const CategoriasTab = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const canCreate = user?.hasPermission ? user.hasPermission('Inventario', 'puede_crear') : false;
  const canEdit = user?.hasPermission ? user.hasPermission('Inventario', 'puede_editar') : false;
  const canDelete = user?.hasPermission ? user.hasPermission('Inventario', 'puede_eliminar') : false;

  const [categories, setCategories] = useState([]);
  const [loadingCats, setLoadingCats] = useState(false);

  // Modals for CRUD
  const [showMainCatModal, setShowMainCatModal] = useState(false);
  const [editingMainCat, setEditingMainCat] = useState(null);
  const [mainCatForm, setMainCatForm] = useState({ nombre: '', descripcion: '', foto: '' });
  const [fotoFile, setFotoFile] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [savingMainCat, setSavingMainCat] = useState(false);
  const [compressedStats, setCompressedStats] = useState(null);

  const [showSubCatModal, setShowSubCatModal] = useState(false);
  const [editingSubCat, setEditingSubCat] = useState(null);
  const [subCatForm, setSubCatForm] = useState({ id_inventario: '', nombre: '', descripcion: '' });
  const [savingSubCat, setSavingSubCat] = useState(false);

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    loading: false,
  });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));

// Load categories and subcategories from backend
  const loadCategoriesData = () => {
    setLoadingCats(true);
    invalidateCatalogCache('/inventarios');
    invalidateCatalogCache('/categorias-inventario');
    api.inventario.inventarios.listar({ activo: 'all' })
      .then(res => {
        const mainCats = Array.isArray(res.data?.data) 
          ? res.data.data 
          : Array.isArray(res.data) 
            ? res.data 
            : [];
        
        api.inventario.categorias.listar({ per_page: 500, activo: 'all' })
          .then(subRes => {
            const subCats = Array.isArray(subRes.data?.data) 
              ? subRes.data.data 
              : Array.isArray(subRes.data) 
                ? subRes.data 
                : [];
            
            // Map subcategories inside parent inventories
            const compiled = mainCats.map(cat => {
              const catId = cat.id ?? cat.id_inventario;
              return {
                id: catId,
                name: cat.nombre,
                description: cat.descripcion,
                foto: cat.foto,
                activo: Boolean(cat.activo ?? true),
                open: false,
                subcategories: subCats
                  .filter(sub => (sub.id_inventario ?? sub.inventario?.id ?? sub.inventario?.id_inventario) === catId)
                  .map(sub => ({
                    id: sub.id ?? sub.id_categoria,
                    name: sub.nombre,
                    description: sub.descripcion,
                    activo: Boolean(sub.activo ?? true),
                  }))
              };
            });
            setCategories(prev => {
              const openMap = {};
              prev.forEach(c => { openMap[c.id] = c.open; });
              return compiled.map(c => ({
                ...c,
                open: openMap[c.id] !== undefined ? openMap[c.id] : false
              }));
            });
          })
          .catch(err => console.error("Error loading subcategories:", err))
          .finally(() => setLoadingCats(false));
      })
      .catch(err => {
        console.error("Error loading main inventories:", err);
        setLoadingCats(false);
      });
  };

  useEffect(() => {
    loadCategoriesData();
  }, []);

  const toggleCategory = (id) => {
    setCategories(prev => prev.map(cat => 
      cat.id === id ? { ...cat, open: !cat.open } : cat
    ));
  };

  // ─── MAIN CATEGORY ACTIONS ────────────────────────────────────────────────
  const handleOpenMainCatModal = (cat = null) => {
    if (fotoPreview) {
      URL.revokeObjectURL(fotoPreview);
    }
    setFotoFile(null);
    setFotoPreview(null);
    setCompressedStats(null);
    setCompressingPhoto(false);

    if (cat) {
      setEditingMainCat(cat);
      setMainCatForm({
        nombre: cat.name,
        descripcion: cat.description || '',
        foto: cat.foto || ''
      });
    } else {
      setEditingMainCat(null);
      setMainCatForm({ nombre: '', descripcion: '', foto: '' });
    }
    setShowMainCatModal(true);
  };

  const handleFotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value so selecting the same file triggers onChange
    e.target.value = '';

    if (file.size > 15 * 1024 * 1024) {
      showToast("La imagen seleccionada no debe superar los 15MB.", "error");
      return;
    }

    setCompressingPhoto(true);
    try {
      const compressed = await compressImage(file, {
        maxWidthOrHeight: 800,
        quality: 0.8,
        fileType: 'image/webp'
      });

      setFotoFile(compressed);
      if (fotoPreview) {
        URL.revokeObjectURL(fotoPreview);
      }
      setFotoPreview(URL.createObjectURL(compressed));
      setCompressedStats({
        originalName: file.name,
        originalSize: formatFileSize(file.size),
        compressedSize: formatFileSize(compressed.size)
      });
      showToast(`Imagen optimizada a WebP (${formatFileSize(compressed.size)})`, "success");
    } catch (err) {
      console.warn("Fallo al comprimir en cliente, usando archivo original:", err);
      setFotoFile(file);
      if (fotoPreview) {
        URL.revokeObjectURL(fotoPreview);
      }
      setFotoPreview(URL.createObjectURL(file));
      setCompressedStats({
        originalName: file.name,
        originalSize: formatFileSize(file.size),
        compressedSize: formatFileSize(file.size)
      });
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleRemoveFoto = () => {
    if (fotoPreview) {
      URL.revokeObjectURL(fotoPreview);
    }
    setFotoFile(null);
    setFotoPreview(null);
    setCompressedStats(null);
    setMainCatForm(prev => ({ ...prev, foto: '' }));
  };

  const handleSaveMainCat = (e) => {
    if (e) e.preventDefault();

    if (!mainCatForm.nombre || !mainCatForm.nombre.trim()) {
      showToast("El nombre de la línea de inventario es obligatorio.", "error");
      return;
    }

    setSavingMainCat(true);
    
    const formData = new FormData();
    formData.append('nombre', mainCatForm.nombre.trim());
    formData.append('descripcion', mainCatForm.descripcion?.trim() || '');
    if (fotoFile) {
      formData.append('foto', fotoFile);
    } else if (editingMainCat && !mainCatForm.foto) {
      // El usuario eliminó explícitamente la foto
      formData.append('foto', '');
    }

    const request = editingMainCat
      ? api.inventario.inventarios.actualizar(editingMainCat.id, formData)
      : api.inventario.inventarios.crear(formData);

    request
      .then(() => {
        showToast(editingMainCat ? "Línea de inventario actualizada con éxito." : "Línea de inventario creada con éxito.", "success");
        setShowMainCatModal(false);
        handleRemoveFoto();
        loadCategoriesData();
      })
      .catch(err => {
        const errors = err.response?.data?.errors;
        const firstError = errors ? Object.values(errors).flat()[0] : null;
        const msg = firstError || err.response?.data?.message || "Error al guardar la línea.";
        showToast(msg, "error");
      })
      .finally(() => {
        setSavingMainCat(false);
      });
  };

  const handleDeleteMainCat = (id, name) => {
    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de eliminar esta línea de inventario?',
      message: `Está a punto de eliminar la línea "${name}". Dejará de mostrarse en el sistema y en la tienda pública, pero los productos y reportes históricos asociados se conservarán.`,
      confirmText: 'Eliminar línea',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          await api.inventario.inventarios.eliminar(id);
          showToast("Línea de inventario eliminada con éxito.", "success");
          loadCategoriesData();
        } catch (err) {
          const msg = err.response?.data?.message || "No se pudo eliminar la línea.";
          showToast(msg, "error");
        } finally {
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  const handleToggleMainCat = async (id, currentActivo, name) => {
    const nuevoEstado = !currentActivo;
    try {
      await api.inventario.inventarios.activar(id, nuevoEstado);
      showToast(
        nuevoEstado 
          ? `Línea "${name}" ahora es visible en la tienda pública.` 
          : `Línea "${name}" ocultada de la tienda pública.`,
        "success"
      );
      loadCategoriesData();
    } catch (err) {
      const msg = err.response?.data?.message || "Error al cambiar el estado de la línea.";
      showToast(msg, "error");
    }
  };

  const handleToggleSubCat = async (subId, currentActivo, name) => {
    const nuevoEstado = !currentActivo;
    try {
      await api.inventario.categorias.activar(subId, nuevoEstado);
      showToast(
        nuevoEstado 
          ? `Categoría "${name}" ahora es visible en la tienda pública.` 
          : `Categoría "${name}" ocultada de la tienda pública.`,
        "success"
      );
      loadCategoriesData();
    } catch (err) {
      const msg = err.response?.data?.message || "Error al cambiar el estado de la categoría.";
      showToast(msg, "error");
    }
  };

  // ─── SUBCATEGORY ACTIONS ───────────────────────────────────────────────────
  const handleOpenSubCatModal = (idInventario, sub = null) => {
    if (sub) {
      setEditingSubCat(sub);
      setSubCatForm({
        id_inventario: idInventario,
        nombre: sub.name,
        descripcion: sub.description || ''
      });
    } else {
      setEditingSubCat(null);
      setSubCatForm({
        id_inventario: idInventario,
        nombre: '',
        descripcion: ''
      });
    }
    setShowSubCatModal(true);
  };

  const handleSaveSubCat = (e) => {
    if (e) e.preventDefault();
    if (!subCatForm.id_inventario || !subCatForm.nombre.trim()) {
      showToast("La línea de inventario y el nombre son obligatorios.", "error");
      return;
    }

    setSavingSubCat(true);
    const payload = {
      id_inventario: Number(subCatForm.id_inventario),
      nombre: subCatForm.nombre.trim(),
      descripcion: subCatForm.descripcion?.trim() || null
    };

    const request = editingSubCat
      ? api.inventario.categorias.actualizar(editingSubCat.id, payload)
      : api.inventario.categorias.crear(payload);

    request
      .then(() => {
        showToast(editingSubCat ? "Subcategoría actualizada." : "Subcategoría creada.", "success");
        setShowSubCatModal(false);
        loadCategoriesData();
      })
      .catch(err => {
        const msg = err.response?.data?.message || "Error al guardar la subcategoría.";
        showToast(msg, "error");
      })
      .finally(() => {
        setSavingSubCat(false);
      });
  };

  const handleDeleteSubCat = (id, name) => {
    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de eliminar esta subcategoría?',
      message: `Está a punto de eliminar la subcategoría "${name}". Dejará de mostrarse en el sistema y en la tienda, pero los productos y reportes históricos asociados se conservarán.`,
      confirmText: 'Eliminar subcategoría',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          await api.inventario.categorias.eliminar(id);
          showToast("Subcategoría eliminada con éxito.", "success");
          loadCategoriesData();
        } catch (err) {
          const msg = err.response?.data?.message || "No se pudo eliminar la categoría.";
          showToast(msg, "error");
        } finally {
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in relative min-h-[250px]">
      {loadingCats && (
        <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center z-10 rounded-xl">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Cargando catálogo...</p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-800 tracking-tight">Líneas de Inventario y Categorías</h2>
          <p className="text-xs text-neutral-400 mt-0.5">Gestión de familias globales de productos, calzado y colecciones de ropa.</p>
        </div>
        {canCreate && (
          <Button 
            onClick={() => handleOpenMainCatModal(null)}
            className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer"
          >
            <Plus size={14} />
            <span>Nueva Línea</span>
          </Button>
        )}
      </div>

      {/* Accordion List */}
      <div className="space-y-3">
        {categories.map((cat) => (
          <div 
            key={cat.id} 
            className={`border rounded-2xl overflow-hidden bg-white shadow-2xs transition-all ${
              cat.activo ? 'border-neutral-200/80 hover:border-neutral-300/80' : 'border-neutral-200 bg-neutral-50/50 opacity-75'
            }`}
          >
            {/* Header Accordion item */}
            <div 
              onClick={() => toggleCategory(cat.id)}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/50 transition-all select-none"
            >
              <div className="flex items-center space-x-3.5">
                <div className={`w-12 h-12 rounded-xl bg-neutral-100 border overflow-hidden flex items-center justify-center shrink-0 shadow-2xs ${
                  cat.activo ? 'border-neutral-200/80' : 'border-neutral-200 grayscale opacity-70'
                }`}>
                  {cat.foto ? (
                    <img 
                      src={cat.foto} 
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-105" 
                      alt={cat.name} 
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <Shirt className="w-5 h-5 text-neutral-400" />
                  )}
                </div>
                <div>
                  <h3 className="font-extrabold text-xs text-neutral-800 tracking-tight">{cat.name}</h3>
                  <p className="text-[10px] text-neutral-400 mt-0.5 font-medium">{cat.description || 'Sin descripción'}</p>
                </div>
              </div>

              <div className="flex items-center space-x-4">
                <span className="text-[10px] text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  {cat.subcategories.length} Categorías
                </span>
                
                <div className="flex items-center space-x-2" onClick={(e) => e.stopPropagation()}>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleToggleMainCat(cat.id, cat.activo, cat.name)}
                      className={`p-1 rounded-lg border transition-all cursor-pointer flex items-center space-x-1 px-2 ${
                        cat.activo
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-neutral-200 bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                      }`}
                      title={cat.activo ? 'Clic para ocultar de la tienda web' : 'Clic para hacer visible en la tienda web'}
                    >
                      {cat.activo ? <Eye size={12} className="text-emerald-600" /> : <EyeOff size={12} className="text-neutral-500" />}
                      <span className="text-[10px] font-bold">{cat.activo ? 'Público' : 'Oculto'}</span>
                    </button>
                  )}
                  {canCreate && (
                    <button 
                      onClick={() => handleOpenSubCatModal(cat.id)}
                      className="p-1 rounded-lg border border-neutral-100 hover:bg-emerald-50 text-emerald-600 transition-all cursor-pointer bg-white"
                      title="Agregar nueva subcategoría"
                    >
                      <Plus size={12} strokeWidth={2.5} />
                    </button>
                  )}
                  {canEdit && (
                    <button 
                      onClick={() => handleOpenMainCatModal(cat)}
                      className="p-1 rounded-lg border border-neutral-100 hover:bg-blue-50 text-blue-600 transition-all cursor-pointer bg-white"
                      title="Editar línea"
                    >
                      <Edit3 size={12} />
                    </button>
                  )}
                  {canDelete && (
                    <button 
                      onClick={() => handleDeleteMainCat(cat.id, cat.name)}
                      className="p-1 rounded-lg border border-neutral-100 hover:bg-red-50 text-red-500 transition-all cursor-pointer bg-white"
                      title="Eliminar línea"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                <div className="text-neutral-400">
                  {cat.open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
              </div>
            </div>

            {/* Expanded subcategories list */}
            {cat.open && (
              <div className="border-t border-neutral-50 bg-neutral-50/30 p-4 animate-fade-in">
                {cat.subcategories.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {cat.subcategories.map((sub, idx) => (
                      <div 
                        key={idx}
                        className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-sm transition-all ${
                          sub.activo 
                            ? 'bg-white border-neutral-100 text-neutral-700 hover:shadow-md hover:border-neutral-200'
                            : 'bg-neutral-100/60 border-neutral-200 text-neutral-400'
                        }`}
                      >
                        <div className="flex flex-col truncate pr-2">
                          <span className="truncate">{sub.name}</span>
                          {!sub.activo && (
                            <span className="text-[8px] font-bold text-neutral-400 uppercase">Oculto</span>
                          )}
                        </div>
                        <div className="flex items-center space-x-1.5 opacity-80 hover:opacity-100 shrink-0">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleToggleSubCat(sub.id, sub.activo, sub.name)}
                              className={`p-0.5 rounded cursor-pointer transition-colors ${
                                sub.activo ? 'text-emerald-600 hover:bg-emerald-50' : 'text-neutral-400 hover:bg-neutral-200'
                              }`}
                              title={sub.activo ? 'Visible en catálogo web (clic para ocultar)' : 'Oculto en catálogo web (clic para activar)'}
                            >
                              {sub.activo ? <Eye size={11} /> : <EyeOff size={11} />}
                            </button>
                          )}
                          {canEdit && (
                            <button 
                              onClick={() => handleOpenSubCatModal(cat.id, sub)}
                              className="text-neutral-400 hover:text-blue-600 p-0.5 cursor-pointer"
                              title="Editar subcategoría"
                            >
                              <Edit3 size={10} />
                            </button>
                          )}
                          {canDelete && (
                            <button 
                              onClick={() => handleDeleteSubCat(sub.id, sub.name)}
                              className="text-neutral-400 hover:text-red-500 p-0.5 cursor-pointer"
                              title="Eliminar subcategoría"
                            >
                              <Trash2 size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-neutral-400 italic text-center py-4 font-bold uppercase tracking-wider">
                    Sin subcategorías registradas para esta línea.
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ─── MODAL: CREATE/EDIT MAIN CATEGORY ──────────────────────────────── */}
      <Modal
        isOpen={showMainCatModal}
        onClose={() => setShowMainCatModal(false)}
        title={editingMainCat ? 'Editar Línea de Inventario' : 'Nueva Línea de Inventario'}
        size="md"
        footer={
          <div className="flex justify-end space-x-2 w-full">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => {
                setShowMainCatModal(false);
                handleRemoveFoto();
              }}
              disabled={savingMainCat || compressingPhoto}
              className="py-2 px-4 rounded-xl cursor-pointer bg-white"
            >
              Cancelar
            </Button>
            <Button 
              type="submit"
              form="form-main-cat"
              onClick={handleSaveMainCat}
              loading={savingMainCat}
              disabled={savingMainCat || compressingPhoto}
              className="bg-[#E31E24] hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold"
            >
              {compressingPhoto ? 'Optimizando foto...' : savingMainCat ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        }
      >
        <form id="form-main-cat" onSubmit={handleSaveMainCat} className="space-y-4 text-xs font-semibold text-neutral-700 pt-1">
          <Input
            label="Nombre de la línea"
            value={mainCatForm.nombre}
            onChange={(e) => setMainCatForm({ ...mainCatForm, nombre: e.target.value })}
            required
            placeholder="Ej: Fajas, Ropa Colombiana"
          />
          <Input
            label="Descripción"
            value={mainCatForm.descripcion}
            onChange={(e) => setMainCatForm({ ...mainCatForm, descripcion: e.target.value })}
            placeholder="Ej: Fajas modeladoras y cinturillas"
          />
          <div className="flex flex-col space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider flex items-center justify-between">
              <span>Foto del Inventario / Portada (Opcional)</span>
              <span className="text-[9px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md font-semibold">
                Auto-WebP
              </span>
            </label>

            {/* Tarjeta de Preview / Carga */}
            {fotoPreview || (mainCatForm.foto && !fotoFile) ? (
              <div className="relative border border-neutral-200 rounded-2xl p-3 bg-neutral-50/60 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-white border border-neutral-200 overflow-hidden shrink-0 shadow-2xs relative">
                    <img 
                      src={fotoPreview || mainCatForm.foto} 
                      alt="Preview" 
                      className="w-full h-full object-cover" 
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-xs font-bold text-neutral-800 truncate">
                        {fotoFile ? fotoFile.name : 'Imagen actual guardada'}
                      </span>
                      <span className="text-[9px] font-extrabold bg-blue-50 text-blue-600 px-1.5 py-0.2 rounded uppercase">
                        WebP
                      </span>
                    </div>
                    {compressedStats ? (
                      <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                        Comprimido: {compressedStats.compressedSize} <span className="text-neutral-400 font-normal line-through">({compressedStats.originalSize})</span>
                      </p>
                    ) : (
                      <p className="text-[10px] text-neutral-400 font-medium mt-0.5">
                        Optimizada en la nube
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <label className="p-2 rounded-xl bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 transition-all cursor-pointer shadow-2xs text-[11px] font-bold flex items-center space-x-1">
                    <UploadCloud size={13} />
                    <span>Cambiar</span>
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleFotoChange}
                      disabled={compressingPhoto}
                      className="hidden"
                    />
                  </label>
                  {(fotoFile || mainCatForm.foto) && (
                    <button
                      type="button"
                      onClick={handleRemoveFoto}
                      className="p-2 rounded-xl bg-rose-50 border border-rose-100 hover:bg-rose-100 text-rose-600 transition-all cursor-pointer text-[11px] font-bold"
                      title="Quitar foto"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="relative border-2 border-dashed border-neutral-200 hover:border-neutral-300 rounded-2xl p-4 flex flex-col items-center justify-center bg-neutral-50/50 hover:bg-neutral-50 transition-all cursor-pointer">
                <input 
                  type="file" 
                  accept="image/*"
                  onChange={handleFotoChange}
                  disabled={compressingPhoto}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                {compressingPhoto ? (
                  <div className="text-center flex flex-col items-center space-y-1.5 py-1 text-[#E31E24]">
                    <div className="w-5 h-5 border-2 border-[#E31E24] border-t-transparent rounded-full animate-spin" />
                    <span className="text-[11px] font-bold">Comprimiendo y convirtiendo a WebP...</span>
                  </div>
                ) : (
                  <div className="text-center flex flex-col items-center space-y-1 py-1">
                    <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500 mb-0.5">
                      <UploadCloud size={16} />
                    </div>
                    <span className="text-xs font-bold text-neutral-700">
                      Haga clic o arrastre una imagen
                    </span>
                    <span className="text-[10px] text-neutral-400 font-medium">
                      JPG, PNG, HEIC o WebP (se optimizará a WebP automáticamente)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

            </form>
      </Modal>

      {/* ─── MODAL: CREATE/EDIT SUBCATEGORY ────────────────────────────────── */}
      <Modal
        isOpen={showSubCatModal}
        onClose={() => setShowSubCatModal(false)}
        title={editingSubCat ? 'Editar Subcategoría' : 'Nueva Subcategoría'}
        size="md"
        footer={
          <div className="flex justify-end space-x-2 w-full">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setShowSubCatModal(false)}
              disabled={savingSubCat}
              className="py-2 px-4 rounded-xl cursor-pointer bg-white"
            >
              Cancelar
            </Button>
            <Button 
              type="submit"
              form="form-sub-cat"
              onClick={handleSaveSubCat}
              loading={savingSubCat}
              disabled={savingSubCat}
              className="bg-[#E31E24] hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold"
            >
              {savingSubCat ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        }
      >
        <form id="form-sub-cat" onSubmit={handleSaveSubCat} className="space-y-4 text-xs font-semibold text-neutral-700 pt-1">
          <Input
                label="Nombre de la subcategoría"
                value={subCatForm.nombre}
                onChange={(e) => setSubCatForm({ ...subCatForm, nombre: e.target.value })}
                required
                placeholder="Ej: Modeladora, Cinturilla"
              />
              <Input
                label="Descripción"
                value={subCatForm.descripcion}
                onChange={(e) => setSubCatForm({ ...subCatForm, descripcion: e.target.value })}
                placeholder="Ej: Compresión alta y látex"
              />

            </form>
      </Modal>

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

export default CategoriasTab;
