import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/http/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { Plus, ArrowLeft, ChevronRight, Shirt } from 'lucide-react';

// Import Generic UI Components
import Button from '../../shared/ui/Button';
import LoadingSpinner from '../../shared/ui/LoadingSpinner';
import ConfirmDialog from '../../shared/ui/ConfirmDialog';
import Pagination from '../../shared/ui/Pagination';

// Import Module-Specific Components
import InventarioFilters from './_components/InventarioFilters';
import InventarioTable from './_components/InventarioTable';
import ProductoFormModal from './_components/ProductoFormModal';
import ProductoEditModal from './_components/ProductoEditModal';
import ProductoDetailModal from './_components/ProductoDetailModal';
import ImprimirEtiquetasModal from './_components/ImprimirEtiquetasModal';
import BrandCreateModal from './_components/BrandCreateModal';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import useBarcodeScanner from '../../hooks/useBarcodeScanner';

const InventarioPage = () => {
  const { categorySlug, subCategorySlug } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const productoIdFromUrl = searchParams.get('producto_id') || searchParams.get('id');
  const buscarFromUrl = searchParams.get('buscar') || searchParams.get('q');

  const { user } = useAuth();
  const { showToast } = useToast();

  // Permisos basados en user.hasPermission y user.permissions (según el backend)
  const isAdmin = Boolean(user?.is_admin);
  const perms = user?.permissions?.Inventario ?? {};
  const canCreate = user?.hasPermission ? user.hasPermission('Inventario', 'puede_crear') : Boolean(perms.puede_crear);
  const canEdit = user?.hasPermission ? user.hasPermission('Inventario', 'puede_editar') : Boolean(perms.puede_editar);
  const canEditAdvanced = canEdit;
  const canDelete = user?.hasPermission ? user.hasPermission('Inventario', 'puede_eliminar') : Boolean(perms.puede_eliminar);

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    confirmText: 'Confirmar',
    variant: 'danger',
    loading: false,
  });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));

  // Ref para AbortController del scanner de código de barras.
  // Evita doble-fetch cuando el lector dispara dos eventos rápidos seguidos.
  const barcodeControllerRef = useRef(null);

  const handleBarcodeScan = useCallback((code) => {
    if (!code) return;
    // Guard anti-doble-disparo del lector hardware
    if (barcodeControllerRef.current) barcodeControllerRef.current.abort();
    const controller = new AbortController();
    barcodeControllerRef.current = controller;

    setLoading(true);
    api.inventario.productos.buscarPorCodigo(code)
      .then(res => {
        if (controller.signal.aborted) return; // componente desmontado o nueva lectura
        const found = res.data?.data || res.data;
        if (found && found.id) {
          showToast(`Producto encontrado: "${found.nombre || found.nombre_p}"`, "success");
          handleOpenDetailModal(found.id);
        } else {
          handleProductNotFound(code);
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        console.warn("Error en búsqueda por código de barras:", err);
        handleProductNotFound(code);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProductNotFound = (code) => {
    setConfirmState({
      isOpen: true,
      title: 'Producto no encontrado',
      message: `No se encontró ningún producto con el código de barras "${code}". ¿Desea registrar un nuevo producto en esta categoría?`,
      confirmText: 'Registrar producto',
      cancelText: 'Cancelar',
      variant: 'primary',
      onConfirm: () => {
        setProductForm(prev => ({
          ...prev,
          id_categoria: subCategorySlug || prev.id_categoria || ''
        }));
        setSelectedTallas([]);
        setSelectedColores([]);
        setSelectedSizeType('');
        setComboStock({});
        setShowAddProductModal(true);
        setConfirmState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  // Search & Filter states
  const [buscar, setBuscar] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [stockBajoOnly, setStockBajoOnly] = useState(false);
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'grid'

  // Variant Matrix creation states
  const [selectedSizeType, setSelectedSizeType] = useState('');
  const [selectedTallas, setSelectedTallas] = useState([]);
  const [selectedColores, setSelectedColores] = useState([]);
  const [colorTallasMap, setColorTallasMap] = useState({});
  const [comboStock, setComboStock] = useState({});

  // Expandable table rows state
  const [expandedRows, setExpandedRows] = useState({});

  const toggleRowExpand = (productId, e) => {
    if (e) e.stopPropagation();
    setExpandedRows(prev => ({ ...prev, [productId]: !prev[productId] }));
  };

  const formatImgUrl = (url) => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    // Usa VITE_API_URL en lugar de localhost hardcodeado para que funcione en staging/prod.
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:8000')
      .replace(/\/api\/?.*$/, ''); // elimina el sufijo /api/... si lo tiene
    return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const matrizVariantes = useMemo(() => {
    const combinations = [];
    if (selectedColores.length === 0 && selectedTallas.length === 0) {
      return [];
    }

    if (selectedColores.length > 0) {
      selectedColores.forEach(color => {
        const tallasForColor = colorTallasMap[color] || [];
        if (tallasForColor.length > 0) {
          tallasForColor.forEach(talla => {
            const key = `${talla}_${color}`;
            const label = `Talla ${talla} - Color ${color}`;
            combinations.push({ key, label, talla, color });
          });
        } else {
          const key = `Única_${color}`;
          const label = `Color ${color} - Talla Única`;
          combinations.push({ key, label, talla: null, color });
        }
      });
    } else if (selectedTallas.length > 0) {
      selectedTallas.forEach(talla => {
        const key = `${talla}_Único`;
        const label = `Talla ${talla} - Color Único`;
        combinations.push({ key, label, talla, color: null });
      });
    }

    return combinations;
  }, [selectedColores, selectedTallas, colorTallasMap]);

  // Main catalog & product data states
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [subcategories, setSubcategories] = useState([]);
  const [selectedSubCategory, setSelectedSubCategory] = useState(null);
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [sizeCatalog, setSizeCatalog] = useState([]);
  const [colorCatalog, setColorCatalog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isFetchingProducts, setIsFetchingProducts] = useState(false);

  // Product modal creation states
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [productForm, setProductForm] = useState({
    nombre_p: '',
    descripcion: '',
    tipo_manejo: 'stock',
    permite_alquiler: false,
    precio_compra: '',
    precio_venta_base: '',
    precio_alquiler_base: '',
    stock_minimo: '',
    id_marca: '',
    inicial_talla: '',
    inicial_color: '',
    inicial_codigo_barra: '',
    inicial_stock: '1'
  });

  const [disabledCombos, setDisabledCombos] = useState({});
  const [fotoFrente, setFotoFrente] = useState(null);
  const [fotoAtras, setFotoAtras] = useState(null);
  const [fotoCostado, setFotoCostado] = useState(null);
  const [fotoDetalle, setFotoDetalle] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);

  // Batch Print Labels Modal state (upon save or on-demand)
  const [productoAImprimir, setProductoAImprimir] = useState(null);

  // Product edit modal states
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [loadingEditId, setLoadingEditId] = useState(null);
  const [existingPhotos, setExistingPhotos] = useState({
    foto_frente: null,
    foto_atras: null,
    foto_costado: null,
    foto_detalle: null,
  });
  const [editForm, setEditForm] = useState({
    nombre_p: '',
    descripcion: '',
    id_marca: '',
    permite_alquiler: false,
    precio_compra: '',
    precio_venta_base: '',
    precio_alquiler_base: '',
    stock_minimo: 2,
    activo: true
  });

  // Estados de paginación en servidor
  const [pagina, setPagina] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);

  const handleOpenAddProductModal = useCallback(() => {
    const actualSubId = selectedSubCategory?.id_categoria ?? selectedSubCategory?.id ?? subCategorySlug;
    setProductForm({
      nombre_p: '',
      descripcion: '',
      id_categoria: String(actualSubId || ''),
      tipo_manejo: 'stock',
      permite_alquiler: false,
      precio_compra: '',
      precio_venta_base: '',
      precio_alquiler_base: '',
      stock_minimo: '',
      id_marca: '',
      inicial_talla: '',
      inicial_color: '',
      inicial_codigo_barra: '',
      inicial_stock: '1'
    });
    setSelectedTallas([]);
    setSelectedColores([]);
    setColorTallasMap({});
    setSelectedSizeType('');
    setComboStock({});
    setDisabledCombos({});
    setFotoFrente(null);
    setFotoAtras(null);
    setFotoCostado(null);
    setFotoDetalle(null);
    setShowAddProductModal(true);
  }, [selectedSubCategory, subCategorySlug]);

  // Brand creation modal states
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [brandForm, setBrandForm] = useState({ nombre: '', descripcion: '' });
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandError, setBrandError] = useState(null);
  const [brandSelectCallback, setBrandSelectCallback] = useState(null);

  // Global Hardware Barcode Scanner Listener
  useBarcodeScanner({
    onScan: (scannedCode) => {
      handleBarcodeScan(scannedCode);
    },
    enabled: true,
  });

  const handleOpenCreateBrandModal = (initialName, onSelectBrandId) => {
    setBrandForm({ nombre: initialName || '', descripcion: '' });
    setBrandError(null);
    setBrandSelectCallback(() => onSelectBrandId);
    setShowBrandModal(true);
  };

  const handleSaveBrand = async (e) => {
    e.preventDefault();
    if (savingBrand) return;
    if (!brandForm.nombre.trim()) {
      setBrandError("El nombre de la marca es obligatorio.");
      return;
    }

    setSavingBrand(true);
    setBrandError(null);

    try {
      const res = await api.inventario.marcas.crear(brandForm);
      const newBrand = res.data?.data || res.data;
      const brandId = newBrand?.id || newBrand?.id_marca;
      if (newBrand && brandId) {
        const fullBrand = { ...newBrand, id: brandId, id_marca: brandId };
        setBrands(prev => {
          const exists = prev.some(b => String(b.id || b.id_marca) === String(brandId));
          return exists ? prev : [...prev, fullBrand];
        });
        if (typeof brandSelectCallback === 'function') {
          brandSelectCallback(brandId);
        } else {
          setProductForm(prev => ({ ...prev, id_marca: brandId }));
        }
        showToast(`Marca "${newBrand.nombre}" registrada y seleccionada con éxito.`, "success");
        setShowBrandModal(false);
      }
    } catch (err) {
      const errors = err.response?.data?.errors;
      const msg = errors
        ? Object.values(errors).flat().join(" ")
        : (err.response?.data?.message || "Ocurrió un error al registrar la marca.");
      setBrandError(msg);
    } finally {
      setSavingBrand(false);
    }
  };

  // Product detail states
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [activePhotoUrl, setActivePhotoUrl] = useState(null);

  const handleOpenDetailModal = (productId) => {
    setLoadingDetail(true);
    setShowDetailModal(true);
    setActivePhotoUrl(null);
    api.inventario.productos.obtener(productId)
      .then(res => {
        const detail = res.data?.data || res.data || null;
        setSelectedProduct(detail);
        const firstPhoto = detail?.fotos?.find(f => f.es_principal)?.url || detail?.fotos?.[0]?.url || detail?.foto_principal || null;
        setActivePhotoUrl(firstPhoto);
      })
      .catch(err => {
        console.error("Error loading product detail:", err);
        showToast("Error al cargar los detalles del producto.", "error");
        setShowDetailModal(false);
      })
      .finally(() => setLoadingDetail(false));
  };

  // Manejo de redirecciones directas desde notificaciones
  useEffect(() => {
    if (productoIdFromUrl) {
      handleOpenDetailModal(productoIdFromUrl);
    }
  }, [productoIdFromUrl]);

  useEffect(() => {
    if (buscarFromUrl) {
      setBuscar(buscarFromUrl);
    }
  }, [buscarFromUrl]);

  const extractPhotos = (p) => {
    const photosMap = {
      foto_frente: null,
      foto_atras: null,
      foto_costado: null,
      foto_detalle: null,
    };
    if (Array.isArray(p.fotos) && p.fotos.length > 0) {
      p.fotos.forEach(f => {
        const tipo = f.tipo_foto?.toLowerCase();
        if (tipo === 'frente' || f.es_principal) photosMap.foto_frente = f.url;
        else if (tipo === 'atras' || tipo === 'posterior') photosMap.foto_atras = f.url;
        else if (tipo === 'costado' || tipo === 'lateral') photosMap.foto_costado = f.url;
        else if (tipo === 'detalle') photosMap.foto_detalle = f.url;
      });
    } else if (p.foto || p.foto_principal) {
      photosMap.foto_frente = p.foto || p.foto_principal;
    }
    return photosMap;
  };

  const populateEditForm = (targetProduct) => {
    setExistingPhotos(extractPhotos(targetProduct));
    setEditForm({
      nombre_p: targetProduct.nombre || targetProduct.nombre_p || '',
      descripcion: targetProduct.descripcion || '',
      id_categoria: String(targetProduct.id_categoria || targetProduct.categoria?.id || targetProduct.categoria?.id_categoria || subCategorySlug || ''),
      codigo_barras: targetProduct.codigo_barras || targetProduct.sku || '',
      tipo_manejo: targetProduct.tipo_manejo || 'stock',
      id_marca: targetProduct.id_marca || (targetProduct.marca?.id) || '',
      permite_alquiler: Boolean(targetProduct.permite_alquiler),
      precio_compra: isAdmin && targetProduct.precio_compra !== null && targetProduct.precio_compra !== undefined ? targetProduct.precio_compra : '',
      precio_venta_base: targetProduct.precio_venta_base || targetProduct.precio_venta || '',
      precio_alquiler_base: targetProduct.precio_alquiler_base || '',
      stock_minimo: targetProduct.stock_minimo !== undefined && targetProduct.stock_minimo !== null ? targetProduct.stock_minimo : 2,
      activo: targetProduct.estado === 'activo' || targetProduct.activo === true,
      foto_frente: null,
      foto_atras: null,
      foto_costado: null,
      foto_detalle: null,
    });
  };

  const handleOpenEditModal = async (product, e) => {
    if (e) e.stopPropagation();
    if (!product || !product.id) return;

    setLoadingEditId(product.id);

    try {
      // 1. Obtener el detalle completo (variantes, fotos, stock) del backend ANTES de abrir el modal
      // para evitar condiciones de carrera donde un fetch en segundo plano sobreescriba lo que el usuario digita
      const res = await api.inventario.productos.obtener(product.id);
      const detail = res.data?.data || res.data || product;

      setEditingProduct(detail);
      populateEditForm(detail);
      setShowEditProductModal(true);
    } catch (err) {
      console.warn("No se pudo cargar el detalle completo del servidor, abriendo con datos base:", err);
      // Fallback seguro en caso de error de conexión
      setEditingProduct(product);
      populateEditForm(product);
      setShowEditProductModal(true);
    } finally {
      setLoadingEditId(null);
    }
  };

  const fetchProductsList = useCallback(async (
    page = pagina,
    size = perPage,
    catIdOverride = undefined,
    signal = undefined
  ) => {
    let targetCatId = catIdOverride;
    if (!targetCatId) {
      if (selectedSubCategory?.id_categoria) {
        targetCatId = selectedSubCategory.id_categoria;
      } else if (selectedSubCategory?.id) {
        targetCatId = selectedSubCategory.id;
      } else if (subCategorySlug && /^\d+$/.test(String(subCategorySlug))) {
        targetCatId = parseInt(subCategorySlug, 10);
      }
    }

    const realInvId = (categorySlug && !isNaN(Number(categorySlug)))
      ? Number(categorySlug)
      : (selectedCategory?.id_inventario ?? selectedCategory?.id);

    // Si no hay categoría ni inventario pero SÍ hay texto de búsqueda,
    // permitir la consulta global (el backend acepta buscar sin id_categoria).
    const hayBusqueda = !!(buscar && buscar.trim());
    if (!targetCatId && !realInvId && !hayBusqueda) {
      setProducts([]);
      setTotalPaginas(1);
      setTotalProducts(0);
      return [];
    }

    setIsFetchingProducts(true);
    try {
      // Cuando el usuario está buscando por texto, ignorar id_categoria para que
      // la búsqueda cruce todas las subcategorías de la línea (ej: todos los Vestidos).
      // Sin búsqueda activa, filtrar normalmente por subcategoría.
      const hayBusqueda = !!(buscar && buscar.trim());
      const filterParams = {
        id_categoria: (!hayBusqueda && targetCatId) ? targetCatId : undefined,
        id_inventario: (hayBusqueda || !targetCatId) ? realInvId : undefined,
        buscar: hayBusqueda ? buscar.trim() : undefined,
        id_marca: selectedBrand || undefined,
        page: page,
        per_page: size,
      };

      const res = await api.inventario.productos.listar(filterParams, { signal });
      const list = res.data?.data || res.data || [];
      const meta = res.data?.meta;

      setProducts(list);
      if (meta) {
        setPagina(meta.current_page || page);
        setTotalPaginas(meta.last_page || 1);
        setTotalProducts(meta.total || list.length);
      } else {
        setPagina(page);
        setTotalPaginas(1);
        setTotalProducts(list.length);
      }
      return list;
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED' || err.name === 'AbortError') return;
      console.error("Error loading products:", err);
      setProducts([]);
    } finally {
      if (!signal?.aborted) {
        setIsFetchingProducts(false);
      }
    }
  }, [pagina, perPage, selectedSubCategory, subCategorySlug, categorySlug, selectedCategory, buscar, selectedBrand]);

  const handlePageChange = (newPage) => {
    setPagina(newPage);
    fetchProductsList(newPage, perPage);
  };

  const handlePerPageChange = (newPerPage) => {
    const pSize = Number(newPerPage);
    setPerPage(pSize);
    setPagina(1);
    fetchProductsList(1, pSize);
  };

  const handleUpdateProduct = (e) => {
    e.preventDefault();
    // Guard anti-doble-submit
    if (loading) return;
    if (!editForm.nombre_p.trim() || !editForm.precio_venta_base) return;

    setLoading(true);

    const hasFiles = editForm.foto_frente || editForm.foto_atras || editForm.foto_costado || editForm.foto_detalle;
    let updatePayload;

    if (hasFiles) {
      updatePayload = new FormData();
      updatePayload.append('nombre_p', editForm.nombre_p);
      if (editForm.descripcion) updatePayload.append('descripcion', editForm.descripcion);
      if (editForm.id_categoria) updatePayload.append('id_categoria', editForm.id_categoria);
      if (editForm.tipo_manejo) updatePayload.append('tipo_manejo', editForm.tipo_manejo);
      if (editForm.id_marca) updatePayload.append('id_marca', editForm.id_marca);
      updatePayload.append('permite_alquiler', editForm.permite_alquiler ? '1' : '0');
      if (isAdmin && editForm.precio_compra) updatePayload.append('precio_compra', editForm.precio_compra);
      updatePayload.append('precio_venta_base', editForm.precio_venta_base);
      if (editForm.permite_alquiler && editForm.precio_alquiler_base) {
        updatePayload.append('precio_alquiler_base', editForm.precio_alquiler_base);
      }
      if (editForm.tipo_manejo !== 'pieza_unica') {
        const smVal = editForm.stock_minimo !== '' && editForm.stock_minimo !== null && !isNaN(editForm.stock_minimo)
          ? parseInt(editForm.stock_minimo, 10)
          : 2;
        updatePayload.append('stock_minimo', smVal);
      }
      updatePayload.append('activo', editForm.activo ? '1' : '0');

      if (editForm.foto_frente) updatePayload.append('foto_frente', editForm.foto_frente);
      if (editForm.foto_atras) updatePayload.append('foto_atras', editForm.foto_atras);
      if (editForm.foto_costado) updatePayload.append('foto_costado', editForm.foto_costado);
      if (editForm.foto_detalle) updatePayload.append('foto_detalle', editForm.foto_detalle);

      if (editForm.eliminar_foto_atras) updatePayload.append('eliminar_foto_atras', '1');
      if (editForm.eliminar_foto_costado) updatePayload.append('eliminar_foto_costado', '1');
      if (editForm.eliminar_foto_detalle) updatePayload.append('eliminar_foto_detalle', '1');
    } else {
      updatePayload = {
        nombre_p: editForm.nombre_p,
        descripcion: editForm.descripcion,
        id_categoria: editForm.id_categoria ? parseInt(editForm.id_categoria, 10) : undefined,
        tipo_manejo: editForm.tipo_manejo,
        id_marca: editForm.id_marca ? parseInt(editForm.id_marca, 10) : null,
        permite_alquiler: editForm.permite_alquiler,
        ...(isAdmin && editForm.precio_compra ? { precio_compra: parseFloat(editForm.precio_compra) } : {}),
        precio_venta_base: parseFloat(editForm.precio_venta_base),
        precio_alquiler_base: editForm.permite_alquiler && editForm.precio_alquiler_base ? parseFloat(editForm.precio_alquiler_base) : null,
        stock_minimo: editForm.tipo_manejo === 'pieza_unica'
          ? null
          : (editForm.stock_minimo !== '' && editForm.stock_minimo !== null && !isNaN(editForm.stock_minimo) ? parseInt(editForm.stock_minimo, 10) : 2),
        activo: editForm.activo,
        eliminar_foto_atras: editForm.eliminar_foto_atras ? true : undefined,
        eliminar_foto_costado: editForm.eliminar_foto_costado ? true : undefined,
        eliminar_foto_detalle: editForm.eliminar_foto_detalle ? true : undefined,
      };
    }

    api.inventario.productos.actualizar(editingProduct.id, updatePayload)
      .then(() => {
        showToast("Producto actualizado con éxito.", "success");
        setShowEditProductModal(false);
        setEditingProduct(null);
        return fetchProductsList();
      })
      .catch(err => {
        const errors = err.response?.data?.errors;
        const msg = errors ? Object.values(errors).flat().join(" ") : (err.response?.data?.message || "Error al actualizar el producto.");
        showToast(msg, "error");
      })
      .finally(() => setLoading(false));
  };

  const handleDeleteProduct = (productId, e) => {
    if (e) e.stopPropagation();

    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de eliminar este producto?',
      message: 'Está a punto de eliminar este producto. Esta acción no se puede deshacer.',
      confirmText: 'Eliminar producto',
      cancelText: 'Cancelar',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        setLoading(true);
        try {
          await api.inventario.productos.eliminar(productId);
          showToast("Producto eliminado con éxito.", "success");
          await fetchProductsList();
        } catch (err) {
          const msg = err.response?.data?.message || "No se pudo eliminar el producto.";
          showToast(msg, "error");
        } finally {
          setLoading(false);
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  useEffect(() => {
    if (selectedProduct?.fotos && selectedProduct.fotos.length > 0) {
      const principal = selectedProduct.fotos.find(f => f.es_principal) || selectedProduct.fotos[0];
      setActivePhotoUrl(principal.url);
    } else if (selectedProduct?.foto_principal) {
      setActivePhotoUrl(selectedProduct.foto_principal);
    } else {
      setActivePhotoUrl(null);
    }
  }, [selectedProduct]);

  // Helper to map category placeholder images
  const getCategoryPlaceholderImage = (name) => {
    if (!name) return 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500&h=350&fit=crop&q=80';
    const n = name.toLowerCase();
    if (n.includes('novia')) return 'https://images.unsplash.com/photo-1594552072238-b8a33785b261?w=500&h=350&fit=crop&q=80';
    if (n.includes('fiesta') || n.includes('vestido')) return 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=500&h=350&fit=crop&q=80';
    if (n.includes('accesorio') || n.includes('velo') || n.includes('tocado')) return 'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=500&h=350&fit=crop&q=80';
    if (n.includes('faja')) return 'https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=500&h=350&fit=crop&q=80';
    if (n.includes('brasil')) return 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500&h=350&fit=crop&q=80';
    if (n.includes('colombia')) return 'https://images.unsplash.com/photo-1567401893930-7becd11209b5?w=500&h=350&fit=crop&q=80';
    return 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500&h=350&fit=crop&q=80';
  };

  // 1. Fetch main categories on mount & redirect if on root /gestion
  useEffect(() => {
    // Para el usuario administrativo, cargar TODAS las líneas (activas y ocultas de la web)
    api.inventario.inventarios.listar({ activo: 'all' })
      .then(res => {
        const items = res.data?.data || res.data || [];
        setCategories(items);
        if ((!categorySlug || categorySlug === 'gestion') && items.length > 0) {
          const firstCat = items[0];
          const firstSub = Array.isArray(firstCat.categorias) && firstCat.categorias.length > 0
            ? (firstCat.categorias[0].id_categoria ?? firstCat.categorias[0].id)
            : null;
          if (firstSub) {
            navigate(`/admin/inventario/${firstCat.id}/${firstSub}`, { replace: true });
          } else {
            navigate(`/admin/inventario/${firstCat.id}`, { replace: true });
          }
        }
      })
      .catch(err => console.error("Error loading main categories:", err));
  }, [categorySlug, navigate]);

  // Fetch Catalogs once on mount
  useEffect(() => {
    api.inventario.marcas.listar()
      .then(res => {
        const raw = res.data?.data || res.data || [];
        const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
        setBrands(list);
      })
      .catch(err => {
        console.error("Error loading brands:", err);
        setBrands([]);
      });

    api.inventario.tallas.listar()
      .then(res => {
        const raw = res.data?.data || res.data || [];
        const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
        setSizeCatalog(list);
      })
      .catch(err => {
        console.error("Error loading sizes:", err);
        setSizeCatalog([]);
      });

    api.inventario.colores.listar()
      .then(res => {
        const raw = res.data?.data || res.data || [];
        const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
        setColorCatalog(list);
      })
      .catch(err => {
        console.error("Error loading colors:", err);
        setColorCatalog([]);
      });
  }, []);

  // 2. Fetch category / subcategory navigation details & auto-select first subcategory
  useEffect(() => {
    let isCancelled = false;

    if (!categorySlug || categorySlug === 'gestion') {
      return;
    }

    if (categorySlug && !subCategorySlug) {
      setLoading(true);
      setProducts([]); // Limpiar productos inmediatamente para evitar mostrar los de la categoría anterior
      api.inventario.inventarios.obtener(categorySlug)
        .then(res => {
          if (isCancelled) return;
          const detail = res.data?.data || res.data || {};
          setSelectedCategory(detail);
          const subs = detail.categorias || [];
          setSubcategories(subs);
          if (subs.length > 0) {
            const firstSubId = subs[0].id_categoria ?? subs[0].id;
            setSelectedSubCategory(subs[0]);
            navigate(`/admin/inventario/${categorySlug}/${firstSubId}`, { replace: true });
          } else {
            setSelectedSubCategory(null);
          }
        })
        .catch(err => {
          if (isCancelled) return;
          console.error("Error loading category details:", err);
          setSelectedCategory(null);
          setSubcategories([]);
          setProducts([]);
        })
        .finally(() => {
          if (!isCancelled) setLoading(false);
        });
      return;
    }

    if (categorySlug && subCategorySlug) {
      setLoading(true);
      api.inventario.categorias.obtener(subCategorySlug)
        .then(res => {
          if (isCancelled) return;
          const detail = res.data?.data || res.data || {};
          setSelectedSubCategory(detail);
          if (detail.inventario) {
            setSelectedCategory(detail.inventario);
          }
          const invId = detail.id_inventario || detail.inventario?.id_inventario || categorySlug;
          if (invId) {
            api.inventario.inventarios.obtener(invId)
              .then(invRes => {
                if (isCancelled) return;
                const invDetail = invRes.data?.data || invRes.data || {};
                if (invDetail.categorias && invDetail.categorias.length > 0) {
                  setSubcategories(invDetail.categorias);
                }
              })
              .catch(() => { });
          }
        })
        .catch(err => {
          if (isCancelled) return;
          console.error("Error loading subcategory:", err);
        })
        .finally(() => {
          if (!isCancelled) setLoading(false);
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [categorySlug, subCategorySlug, navigate]);

  // 3. Fetch products for active subcategory or category with search & brand filters
  useEffect(() => {
    const controller = new AbortController();

    if (!categorySlug || categorySlug === 'gestion') {
      return;
    }

    // Si no hay subcategoría Y tampoco hay texto de búsqueda, no disparar consulta intermedia
    // (esperar la redirección automática a la primera subcategoría).
    // Pero si el usuario está escribiendo, sí hacer la búsqueda global.
    const hayBusqueda = !!(buscar && buscar.trim());
    if (!subCategorySlug && !hayBusqueda) {
      return;
    }

    setPagina(1);
    fetchProductsList(1, perPage, undefined, controller.signal);

    return () => {
      controller.abort();
    };
  }, [categorySlug, subCategorySlug, buscar, selectedBrand, perPage]);

  const groupedSizes = sizeCatalog.reduce((groups, item) => {
    const type = item.tipo_talla || 'General';
    if (!groups[type]) groups[type] = [];
    groups[type].push(item);
    return groups;
  }, {});

  // mappedProducts en useMemo para evitar recalcular la transformación completa
  // (Set, Map, reduce de stock) en cada re-render causado por cambios de estado local
  // (apertura de modales, loading, etc.).
  const mappedProducts = useMemo(() => products.map(p => {
    let totalStock = p.stock_total !== undefined ? p.stock_total : 0;
    let sku = `PROD-${p.id}`;

    if (p.tipo_manejo === 'stock' && p.variantes && p.variantes.length > 0) {
      if (p.stock_total === undefined) {
        totalStock = p.variantes.reduce((sum, v) => sum + (v.stock || v.stock_actual || 0), 0);
      }
      sku = p.variantes[0]?.codigo || p.variantes[0]?.codigo_barra || `PROD-${p.id}`;
    } else if (p.tipo_manejo === 'pieza_unica' && p.piezas_unicas && p.piezas_unicas.length > 0) {
      if (p.stock_total === undefined) {
        totalStock = p.piezas_unicas.length;
      }
      sku = p.piezas_unicas[0]?.codigo || p.piezas_unicas[0]?.codigo_barra || `PROD-${p.id}`;
    }

    const stockMinimo = p.stock_minimo !== undefined ? p.stock_minimo : 2;
    const isStockBajo = p.stock_bajo !== undefined ? p.stock_bajo : (totalStock <= stockMinimo);

    const fotoUrl = formatImgUrl(p.foto_principal || p.fotos?.find(f => f.es_principal)?.url || p.fotos?.[0]?.url);

    const sizeSet = new Set();
    const colorMap = new Map();

    if (p.variantes) {
      p.variantes.forEach(v => {
        if (v.activo !== false && v.activo !== 0) {
          if (v.talla) sizeSet.add(v.talla);
          const colorObj = typeof v.color === 'object' ? v.color : null;
          const name = v.color_nombre || colorObj?.nombre || (typeof v.color === 'string' ? v.color : null);
          const hex = v.color_hex || colorObj?.codigo_hex || '#cccccc';
          if (name) colorMap.set(name, hex);
        }
      });
    }

    if (p.piezas_unicas) {
      p.piezas_unicas.forEach(pu => {
        if (pu.activo !== false && pu.activo !== 0 && pu.estado !== 'baja') {
          if (pu.talla) sizeSet.add(pu.talla);
          const colorObj = typeof pu.color === 'object' ? pu.color : null;
          const name = pu.color_nombre || colorObj?.nombre || (typeof pu.color === 'string' ? pu.color : null);
          const hex = pu.color_hex || colorObj?.codigo_hex || '#cccccc';
          if (name) colorMap.set(name, hex);
        }
      });
    }

    return {
      id: p.id,
      id_producto: p.id,
      sku: sku,
      codigo_barras: p.codigo_barras || sku,
      nombre: p.nombre || p.nombre_p,
      descripcion: p.descripcion,
      id_marca: p.id_marca || p.marca?.id,
      marca: p.marca,
      tipo: p.tipo_manejo === 'pieza_unica' ? 'P. Única' : 'Stock',
      tipo_manejo: p.tipo_manejo,
      permite_alquiler: Boolean(p.permite_alquiler),
      precio_compra: p.precio_compra || 0,
      precio_venta: p.precio_venta_base || 0,
      precio_alquiler_base: p.precio_alquiler_base || null,
      stock_minimo: stockMinimo,
      stock_total: totalStock,
      stock_bajo: isStockBajo,
      estado: (p.activo ?? true) ? 'activo' : 'inactivo',
      activo: p.activo ?? true,
      foto: fotoUrl,
      variantes: p.variantes || [],
      piezas_unicas: p.piezas_unicas || [],
      tallasDisponibles: Array.from(sizeSet),
      coloresDisponibles: Array.from(colorMap.entries()).map(([nombre, hex]) => ({ nombre, hex, codigo_hex: hex }))
    };
  }).filter(p => !stockBajoOnly || p.stock_bajo), [products, stockBajoOnly]);

  // Handle save new product with FormData
  const handleSaveProduct = (e) => {
    e.preventDefault();
    // Guard anti-doble-submit (Enter en input mientras loading)
    if (loading) return;
    if (!productForm.nombre_p.trim()) {
      showToast("El nombre del producto es obligatorio.", "warning");
      return;
    }
    if (!productForm.precio_compra || Number(productForm.precio_compra) <= 0) {
      showToast("El precio de compra debe ser un valor positivo mayor a 0.", "warning");
      return;
    }
    if (!productForm.precio_venta_base || Number(productForm.precio_venta_base) <= 0) {
      showToast("El precio de venta debe ser un valor positivo mayor a 0.", "warning");
      return;
    }
    if (productForm.permite_alquiler && (!productForm.precio_alquiler_base || Number(productForm.precio_alquiler_base) <= 0)) {
      showToast("El precio de alquiler debe ser un valor positivo mayor a 0.", "warning");
      return;
    }
    if (!fotoFrente) {
      showToast("La foto de frente del producto es obligatoria.", "warning");
      return;
    }

    const permiteAlquilerVal = productForm.permite_alquiler;
    const tipoManejoVal = productForm.tipo_manejo;

    let targetCatId = null;
    if (productForm.id_categoria && /^\d+$/.test(String(productForm.id_categoria))) {
      targetCatId = parseInt(productForm.id_categoria, 10);
    } else if (selectedSubCategory?.id_categoria) {
      targetCatId = selectedSubCategory.id_categoria;
    } else if (selectedSubCategory?.id) {
      targetCatId = selectedSubCategory.id;
    } else if (subCategorySlug && /^\d+$/.test(String(subCategorySlug))) {
      targetCatId = parseInt(subCategorySlug, 10);
    } else {
      const match = subcategories.find(s => String(s.slug) === String(productForm.id_categoria || subCategorySlug));
      if (match) targetCatId = match.id_categoria || match.id;
    }

    if (!targetCatId) {
      showToast("Seleccione una subcategoría válida para el producto.", "warning");
      return;
    }

    const formData = new FormData();
    formData.append('id_categoria', targetCatId);
    formData.append('nombre_p', productForm.nombre_p.trim());
    formData.append('descripcion', productForm.descripcion || '');
    formData.append('tipo_manejo', tipoManejoVal);
    formData.append('permite_alquiler', permiteAlquilerVal ? '1' : '0');
    if (productForm.precio_compra) formData.append('precio_compra', productForm.precio_compra);
    formData.append('precio_venta_base', productForm.precio_venta_base);
    if (permiteAlquilerVal && productForm.precio_alquiler_base) {
      formData.append('precio_alquiler_base', productForm.precio_alquiler_base);
    }
    if (tipoManejoVal === 'stock') {
      const smVal = productForm.stock_minimo !== '' && productForm.stock_minimo !== null && !isNaN(productForm.stock_minimo)
        ? parseInt(productForm.stock_minimo, 10)
        : 2;
      formData.append('stock_minimo', smVal);
    }
    formData.append('foto_frente', fotoFrente);
    if (fotoAtras) formData.append('foto_atras', fotoAtras);
    if (productForm.id_marca) formData.append('id_marca', productForm.id_marca);
    if (fotoCostado) formData.append('foto_costado', fotoCostado);
    if (fotoDetalle) formData.append('foto_detalle', fotoDetalle);
    // Preparar variantes o piezas en bloque para creación atómica en 1 sola petición HTTP
    if (tipoManejoVal === 'stock') {
      const variantesList = [];
      if (matrizVariantes.length > 0) {
        matrizVariantes.forEach(variant => {
          if (disabledCombos[variant.key]) return; // Omitir variantes deshabilitadas

          const tallaObj = sizeCatalog.find(s => s.valor === variant.talla);
          const colorObj = colorCatalog.find(c => c.nombre === variant.color);
          const stockVal = comboStock[variant.key] !== undefined && comboStock[variant.key] !== '' ? Math.max(0, parseInt(comboStock[variant.key]) || 0) : 0;

          variantesList.push({
            id_talla: tallaObj ? (tallaObj.id || tallaObj.id_talla) : null,
            id_color: colorObj ? (colorObj.id || colorObj.id_color) : null,
            talla: variant.talla,
            color: variant.color,
            stock_actual: stockVal,
            ...(productForm.precio_compra ? { precio_compra: parseFloat(productForm.precio_compra) } : {}),
            precio_venta: parseFloat(productForm.precio_venta_base) || null
          });
        });
      }
      if (variantesList.length > 0) {
        formData.append('variantes', JSON.stringify(variantesList));
      }
    } else {
      const piezasList = [];
      if (matrizVariantes.length > 0) {
        matrizVariantes.forEach(piece => {
          const tallaObj = sizeCatalog.find(s => s.valor === piece.talla);
          const colorObj = colorCatalog.find(c => c.nombre === piece.color);

          piezasList.push({
            id_talla: tallaObj ? (tallaObj.id || tallaObj.id_talla) : null,
            id_color: colorObj ? (colorObj.id || colorObj.id_color) : null,
            talla: piece.talla,
            color: piece.color,
            estado: 'disponible',
            ...(productForm.precio_compra ? { precio_compra: parseFloat(productForm.precio_compra) } : {}),
            precio_venta: parseFloat(productForm.precio_venta_base) || null,
            precio_alquiler: parseFloat(productForm.precio_alquiler_base) || null
          });
        });
      } else {
        piezasList.push({
          id_talla: null,
          id_color: null,
          talla: null,
          color: null,
          estado: 'disponible',
          ...(productForm.precio_compra ? { precio_compra: parseFloat(productForm.precio_compra) } : {}),
          precio_venta: parseFloat(productForm.precio_venta_base) || null,
          precio_alquiler: parseFloat(productForm.precio_alquiler_base) || null
        });
      }
      if (piezasList.length > 0) {
        formData.append('piezas', JSON.stringify(piezasList));
      }
    }

    setLoading(true);
    setUploadProgress(0);

    api.inventario.productos.crear(formData, {
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      }
    })
      .then(res => {
        const created = res.data?.data || res.data;
        return created;
      })
      .then((detailRes) => {
        const fullCreatedProd = detailRes?.data?.data || detailRes?.data || detailRes || null;

        setShowAddProductModal(false);
        setSelectedTallas([]);
        setSelectedColores([]);
        setColorTallasMap({});
        setSelectedSizeType('');
        setComboStock({});
        setDisabledCombos({});
        setProductForm({
          nombre_p: '',
          descripcion: '',
          tipo_manejo: 'stock',
          permite_alquiler: false,
          precio_compra: '',
          precio_venta_base: '',
          precio_alquiler_base: '',
          stock_minimo: '',
          id_marca: '',
          inicial_talla: '',
          inicial_color: '',
          inicial_codigo_barra: '',
          inicial_stock: '1'
        });
        setFotoFrente(null);
        setFotoAtras(null);
        setFotoCostado(null);
        setFotoDetalle(null);

        showToast("Producto y su inventario inicial registrados con éxito.", "success");

        // Abrir modal de confirmación de impresión de etiquetas para todas las variantes
        if (fullCreatedProd) {
          setProductoAImprimir(fullCreatedProd);
        }

        return fetchProductsList();
      })
      .catch(err => {
        const errors = err.response?.data?.errors;
        const msg = errors
          ? Object.values(errors).flat().join(" ")
          : (err.response?.data?.message || "Ocurrió un error al guardar el producto y sus datos.");
        showToast(msg, "error");
      })
      .finally(() => {
        setLoading(false);
        setUploadProgress(null);
      });
  };

  return (
    <div className="space-y-4 font-sans select-none">
      {loading && !selectedCategory && !selectedSubCategory ? (
        /* Skeleton durante la navegación inicial */
        <div className="space-y-4 animate-pulse">
          <div className="h-16 rounded-2xl bg-neutral-100" />
          <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
            <div className="h-10 bg-neutral-50 border-b border-neutral-100" />
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-14 border-b border-neutral-50 flex items-center px-4 space-x-3">
                <div className="w-8 h-8 rounded-xl bg-neutral-100 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-2.5 bg-neutral-100 rounded w-1/3" />
                  <div className="h-2 bg-neutral-50 rounded w-1/4" />
                </div>
                <div className="w-16 h-5 bg-neutral-100 rounded-full" />
                <div className="w-12 h-5 bg-neutral-100 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ) : (selectedCategory || selectedSubCategory) ? (
        <div className="space-y-4 animate-fade-in">
          {/* UNIFIED BLOCK: Section Header + Breadcrumbs + Action Button + Subcategory Selector Pills + Filters */}
          <SectionHeader
            title={selectedSubCategory?.nombre || selectedCategory?.nombre || 'Inventario'}
            subtitle={selectedSubCategory?.descripcion || selectedCategory?.descripcion || 'Listado de existencias, marcas, variantes y modalidades importadas.'}
            breadcrumbs={
              selectedSubCategory
                ? [
                  { label: 'Inventario', path: `/admin/inventario/${categorySlug}` },
                  { label: selectedCategory?.nombre || 'Línea', path: `/admin/inventario/${categorySlug}` },
                  { label: selectedSubCategory.nombre }
                ]
                : [
                  { label: 'Inventario', path: `/admin/inventario/${categorySlug}` },
                  { label: selectedCategory?.nombre || 'Línea' }
                ]
            }
            action={
              canCreate && (
                <Button
                  onClick={handleOpenAddProductModal}
                  variant="primary"
                  size="sm"
                  className="flex items-center space-x-1.5 shrink-0 bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-1.5 px-3 rounded-xl shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Agregar Producto</span>
                </Button>
              )
            }
          >
            {/* Selector horizontal de Subcategorías (Pills) si existen varias */}
            {subcategories && subcategories.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {subcategories.map(sub => {
                  const subId = sub.id_categoria ?? sub.id;
                  const isCurrent = String(selectedSubCategory?.id_categoria ?? selectedSubCategory?.id) === String(subId);
                  return (
                    <button
                      key={subId}
                      type="button"
                      onClick={() => {
                        setSelectedSubCategory(sub);
                        navigate(`/admin/inventario/${categorySlug}/${subId}`);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${isCurrent
                        ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100 hover:text-neutral-900'
                        }`}
                    >
                      {sub.nombre}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Barra de Búsqueda y Filtros incorporada en el mismo bloque */}
            <InventarioFilters
              buscar={buscar}
              setBuscar={setBuscar}
              isSearching={isFetchingProducts}
              handleBarcodeScan={handleBarcodeScan}
              selectedBrand={selectedBrand}
              setSelectedBrand={setSelectedBrand}
              brands={brands}
              stockBajoOnly={stockBajoOnly}
              setStockBajoOnly={setStockBajoOnly}
              viewMode={viewMode}
              setViewMode={setViewMode}
              subCategoryName={selectedSubCategory?.nombre || selectedCategory?.nombre || 'todo el inventario'}
              perPage={perPage}
              onPerPageChange={handlePerPageChange}
            />
          </SectionHeader>

          {/* Products Table & Grid Component */}
          <div className={`transition-opacity duration-150 ${isFetchingProducts ? 'opacity-60' : 'opacity-100'}`}>
            <InventarioTable
              mappedProducts={mappedProducts}
              viewMode={viewMode}
              expandedRows={expandedRows}
              toggleRowExpand={toggleRowExpand}
              handleOpenDetailModal={handleOpenDetailModal}
              handleOpenEditModal={handleOpenEditModal}
              handleDeleteProduct={handleDeleteProduct}
              canCreate={canCreate}
              onAddProduct={handleOpenAddProductModal}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          </div>

          {/* Control de Paginación en Servidor */}
          <Pagination
            currentPage={pagina}
            totalPages={totalPaginas}
            onPageChange={handlePageChange}
            totalItems={totalProducts}
            pageSize={perPage}
            className="mt-4"
          />
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-12 text-center border border-neutral-100 shadow-sm space-y-3">
          <Shirt className="w-12 h-12 text-neutral-300 mx-auto" />
          <h3 className="text-base font-bold text-neutral-700">Cargando inventario...</h3>
        </div>
      )}


      {/* MODAL 1: Add Product Form */}
      {showAddProductModal && (
        <ProductoFormModal
          isOpen={showAddProductModal}
          onClose={() => setShowAddProductModal(false)}
          onSubmit={handleSaveProduct}
          productForm={productForm}
          setProductForm={setProductForm}
          categories={categories}
          subcategories={subcategories}
          selectedCategory={selectedCategory}
          selectedSubCategory={selectedSubCategory}
          isCategoryLocked={!!categorySlug}
          brands={brands}
          handleOpenCreateBrandModal={handleOpenCreateBrandModal}
          groupedSizes={groupedSizes}
          selectedSizeType={selectedSizeType}
          setSelectedSizeType={setSelectedSizeType}
          selectedTallas={selectedTallas}
          setSelectedTallas={setSelectedTallas}
          colorCatalog={colorCatalog}
          selectedColores={selectedColores}
          setSelectedColores={setSelectedColores}
          colorTallasMap={colorTallasMap}
          setColorTallasMap={setColorTallasMap}
          onColorCreated={(newCol) => setColorCatalog(prev => [...prev, newCol])}
          getActiveCombinations={() => matrizVariantes}
          disabledCombos={disabledCombos}
          setDisabledCombos={setDisabledCombos}
          comboStock={comboStock}
          setComboStock={setComboStock}
          fotoFrente={fotoFrente}
          setFotoFrente={setFotoFrente}
          fotoAtras={fotoAtras}
          setFotoAtras={setFotoAtras}
          fotoCostado={fotoCostado}
          setFotoCostado={setFotoCostado}
          fotoDetalle={fotoDetalle}
          setFotoDetalle={setFotoDetalle}
          uploadProgress={uploadProgress}
        />
      )}

      {/* MODAL 2: Edit Product Form */}
      {showEditProductModal && editingProduct && (
        <ProductoEditModal
          isOpen={showEditProductModal}
          onClose={() => {
            setShowEditProductModal(false);
            setEditingProduct(null);
          }}
          editForm={editForm}
          setEditForm={setEditForm}
          editingProduct={editingProduct}
          existingPhotos={existingPhotos}
          categories={categories}
          subcategories={subcategories}
          brands={brands}
          handleOpenCreateBrandModal={handleOpenCreateBrandModal}
          sizeCatalog={sizeCatalog}
          colorCatalog={colorCatalog}
          groupedSizes={groupedSizes}
          onColorCreated={(newCol) => setColorCatalog(prev => [...prev, newCol])}
          onProductUpdated={(updatedProduct) => {
            showToast("Producto, tallas, colores y existencias actualizados con éxito.", "success");

            // 1. Actualización optimista inmediata en la tabla local para reflejo a 0ms
            if (updatedProduct) {
              const updatedId = updatedProduct.id || updatedProduct.id_producto;
              if (updatedId) {
                setProducts(prev => prev.map(p => {
                  const currentId = p.id || p.id_producto;
                  if (currentId === updatedId) {
                    return {
                      ...p,
                      ...updatedProduct,
                      nombre: updatedProduct.nombre || updatedProduct.nombre_p || p.nombre,
                      precio_venta: updatedProduct.precio_venta_base || updatedProduct.precio_venta || p.precio_venta,
                    };
                  }
                  return p;
                }));
              }

              // 2. Alerta amigable si el producto fue reasignado a otra subcategoría
              const newSubCatId = String(updatedProduct.id_categoria || updatedProduct.categoria?.id || '');
              const currentSubCatId = String(selectedSubCategory?.id_categoria || selectedSubCategory?.id || '');
              if (newSubCatId && currentSubCatId && newSubCatId !== currentSubCatId) {
                showToast("El producto se actualizó y se asignó a una categoría diferente.", "info");
              }
            }

            fetchProductsList();
          }}
          canEditAdvanced={canEditAdvanced}
          hasInventory={Boolean((editingProduct.variantes && editingProduct.variantes.length > 0) || (editingProduct.piezas_unicas && editingProduct.piezas_unicas.length > 0))}
          isSubmitting={loading}
        />
      )}

      {/* MODAL 3: Product Detail View */}
      {showDetailModal && (
        <ProductoDetailModal
          isOpen={showDetailModal}
          onClose={() => {
            setShowDetailModal(false);
            setSelectedProduct(null);
          }}
          loadingDetail={loadingDetail}
          selectedProduct={selectedProduct}
          selectedCategory={selectedCategory}
          activePhotoUrl={activePhotoUrl}
          setActivePhotoUrl={setActivePhotoUrl}
          formatImgUrl={formatImgUrl}
          getCategoryPlaceholderImage={getCategoryPlaceholderImage}
          onProductUpdated={fetchProductsList}
        />
      )}

      {showBrandModal && (
        <BrandCreateModal
          isOpen={showBrandModal}
          onClose={() => {
            setShowBrandModal(false);
            setBrandForm({ nombre: '', descripcion: '' });
            setBrandError(null);
          }}
          brandForm={brandForm}
          setBrandForm={setBrandForm}
          onSave={handleSaveBrand}
          savingBrand={savingBrand}
          brandError={brandError}
        />
      )}

      {confirmState.isOpen && (
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          onClose={closeConfirm}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          message={confirmState.message}
          confirmText={confirmState.confirmText}
          cancelText={confirmState.cancelText}
          variant={confirmState.variant}
          loading={confirmState.loading}
        />
      )}

      {/* MODAL 4: Batch Print Labels on Product Creation / Demand */}
      {productoAImprimir && (
        <ImprimirEtiquetasModal
          isOpen={Boolean(productoAImprimir)}
          onClose={() => setProductoAImprimir(null)}
          producto={productoAImprimir}
          title="¿Imprimir Etiquetas de este Producto?"
        />
      )}
    </div>
  );
};

export default InventarioPage;
