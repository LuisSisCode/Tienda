import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Card from '../../shared/ui/Card';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import SectionHeader from '../../shared/components/layout/SectionHeader';
import { useToast } from '../../context/ToastContext';
import api from '../../services/http/api';
import { 
  Plus, 
  ShoppingBag, 
  Package, 
  Layers, 
  FileSpreadsheet, 
  FileText,
  Search,
  Eye,
  Calendar,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  Trash2,
  Info,
  Tag,
  Palette,
  QrCode,
  Barcode,
  CreditCard,
  ScanLine,
  PackageOpen,
  Calculator,
  Save,
  Wallet,
  Pencil,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import Modal from '../../shared/ui/Modal';
import ProductoFormModal from '../inventario/_components/ProductoFormModal';
import BrandCreateModal from '../inventario/_components/BrandCreateModal';
import ImprimirEtiquetasModal from '../inventario/_components/ImprimirEtiquetasModal';
import { useAuth } from '../../context/AuthContext';

const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;
const max1 = (val) => { const n = Number(val ?? 1); return isNaN(n) || n <= 0 ? 1 : n; };
const roundTo2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const formatFechaHora = (isoStr) => {
  if (!isoStr) return '—';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    const fecha = d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const hora = d.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${fecha} · ${hora}`;
  } catch { return isoStr; }
};

const getLocalDateTimeString = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const ComprasPage = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const esAdmin = Boolean(user?.is_admin);
  
  // List & Filters State
  const [compras, setCompras] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [debouncedBuscar, setDebouncedBuscar] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todas');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  // HIGH-3: totales reales de todos los registros (no solo la página visible)
  const [totalesGlobales, setTotalesGlobales] = useState({ total_monto: 0, promedio_monto: 0, cantidad_total: 0 });
  const [saldoCajasCerradas, setSaldoCajasCerradas] = useState(null);
  // LOW-2: estado separado para deshabilitar el botón de submit y evitar doble-clic
  const [guardandoCompra, setGuardandoCompra] = useState(false);

  // Anular Compra Modal State
  const [showAnularModal, setShowAnularModal] = useState(false);
  const [compraAAnular, setCompraAAnular] = useState(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [procesandoAnular, setProcesandoAnular] = useState(false);

  // Edit Compra Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [compraAEditar, setCompraAEditar] = useState(null);
  const [editFormData, setEditFormData] = useState({
    fecha_compra: '',
    metodo_pago: 'Efectivo',
    fuente_fondos: 'caja',
    notas: '',
    detalles: []
  });
  const [procesandoEditar, setProcesandoEditar] = useState(false);
  const [cargandoDetalleEdicion, setCargandoDetalleEdicion] = useState(false);

  // Detail Modal State
  const [selectedCompraId, setSelectedCompraId] = useState(null);
  const [compraDetalle, setCompraDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Etiquetas desde "Ver Compra"
  const [showEtiquetasCompraModal, setShowEtiquetasCompraModal] = useState(false);
  const [etiquetasCompraProductoVirtual, setEtiquetasCompraProductoVirtual] = useState(null);

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [tallas, setTallas] = useState([]);
  const [colores, setColores] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [fuenteFondos, setFuenteFondos] = useState('caja');
  const [fechaCompra, setFechaCompra] = useState(getLocalDateTimeString());
  const [notas, setNotas] = useState('');
  const [detallesDraft, setDetallesDraft] = useState([]);

  // Sub-Form (Line Items) State
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [productosFiltrados, setProductosFiltrados] = useState([]);
  const [buscandoProductos, setBuscandoProductos] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  
  // Stock product draft fields — matriz estructurada Color -> Tallas -> Cantidades (igual a Inventario)
  const [compraSelectedColores, setCompraSelectedColores] = useState([]);
  const [compraColorTallasMap, setCompraColorTallasMap] = useState({});
  const [activeSizeTypePerColorCompra, setActiveSizeTypePerColorCompra] = useState({});
  const [compraCantidades, setCompraCantidades] = useState({}); // key: `tallaVal_colorNombre` => cantidad
  const [compraPrecioUnitario, setCompraPrecioUnitario] = useState('');
  const [compraPrecioVenta, setCompraPrecioVenta] = useState('');
  const [busquedaColorCompra, setBusquedaColorCompra] = useState('');
  const [selectedColorFamilyCompra, setSelectedColorFamilyCompra] = useState('Todos');

  const getColorFamilyCompra = (nombre) => {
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

  const coloresFiltradosCompra = useMemo(() => {
    let list = [...colores];
    if (selectedColorFamilyCompra !== 'Todos') {
      list = list.filter(c => getColorFamilyCompra(c.nombre) === selectedColorFamilyCompra);
    }
    if (busquedaColorCompra.trim()) {
      list = list.filter(c => c.nombre.toLowerCase().includes(busquedaColorCompra.toLowerCase()));
    }
    return list.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
  }, [colores, busquedaColorCompra, selectedColorFamilyCompra]);

  // ── ESTADOS DEL FORMULARIO COMPLETO DE NUEVO PRODUCTO (OFICIAL DE INVENTARIO) ──
  const [showNuevoProductoModal, setShowNuevoProductoModal] = useState(false);
  const [productForm, setProductForm] = useState({
    nombre_p: '',
    descripcion: '',
    id_categoria: '',
    tipo_manejo: 'stock',
    permite_alquiler: false,
    precio_compra: '',
    precio_venta_base: '',
    precio_alquiler_base: '',
    stock_minimo: '',
    id_marca: '',
  });

  const [subcategories, setSubcategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [sizeCatalog, setSizeCatalog] = useState([]);
  const [colorCatalog, setColorCatalog] = useState([]);

  // Matriz de variantes para el ProductoFormModal
  const [selectedSizeType, setSelectedSizeType] = useState('');
  const [selectedTallas, setSelectedTallas] = useState([]); 
  const [selectedColores, setSelectedColores] = useState([]); 
  const [colorTallasMap, setColorTallasMap] = useState({}); 
  const [comboStock, setComboStock] = useState({}); 
  const [disabledCombos, setDisabledCombos] = useState({});

  // Fotos
  const [fotoFrente, setFotoFrente] = useState(null);
  const [fotoAtras, setFotoAtras] = useState(null);
  const [fotoCostado, setFotoCostado] = useState(null);
  const [fotoDetalle, setFotoDetalle] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [guardandoProductoForm, setGuardandoProductoForm] = useState(false);

  // Modal de Marcas
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [brandForm, setBrandForm] = useState({ nombre: '', descripcion: '' });
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandError, setBrandError] = useState(null);
  const [brandSelectCallback, setBrandSelectCallback] = useState(null);

  // Modales Rápidos Inline (Tallas, Colores y Variantes)
  const [showNuevaTallaModal, setShowNuevaTallaModal] = useState(false);
  const [nuevaTallaValor, setNuevaTallaValor] = useState('');
  const [guardandoNuevaTalla, setGuardandoNuevaTalla] = useState(false);

  const [showNuevoColorModal, setShowNuevoColorModal] = useState(false);
  const [nuevoColorNombre, setNuevoColorNombre] = useState('');
  const [nuevoColorHex, setNuevoColorHex] = useState('#000000');
  const [guardandoNuevoColor, setGuardandoNuevoColor] = useState(false);



  // Cargar catálogos completos de Inventario
  const cargarCatalogosInventario = useCallback(async () => {
    try {
      const [resCats, resMarcas, resTallas, resColores] = await Promise.all([
        api.inventario.categorias.listar(),
        api.inventario.marcas.listar(),
        api.inventario.tallas.listar(),
        api.inventario.colores.listar(),
      ]);
      const cats = resCats.data?.data ?? resCats.data ?? [];
      const marcas = resMarcas.data?.data ?? resMarcas.data ?? [];
      const tallasLst = resTallas.data?.data ?? resTallas.data ?? [];
      const coloresLst = resColores.data?.data ?? resColores.data ?? [];

      setSubcategories(cats);
      setCategorias(cats);
      setBrands(marcas);
      setSizeCatalog(tallasLst);
      setColorCatalog(coloresLst);
      setTallas(tallasLst);
      setColores(coloresLst);
    } catch (err) {
      console.error('Error al cargar catálogos de inventario:', err);
    }
  }, []);

  useEffect(() => {
    cargarCatalogosInventario();
  }, [cargarCatalogosInventario]);

  // Helpers de Matriz de Tallas para ProductoFormModal
  const groupedSizes = useMemo(() => {
    return sizeCatalog.reduce((groups, item) => {
      const type = item.tipo_talla || 'General';
      if (!groups[type]) groups[type] = [];
      groups[type].push(item);
      return groups;
    }, {});
  }, [sizeCatalog]);

  const getActiveCombinations = useCallback(() => {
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

  // Load Purchases List
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBuscar(buscar);
    }, 400);
    return () => clearTimeout(timer);
  }, [buscar]);

  const cargarCompras = useCallback(async () => {
    if (fechaDesde && fechaHasta && new Date(fechaDesde) > new Date(fechaHasta)) {
      showToast('La fecha desde no puede ser posterior a la fecha hasta.', 'warning');
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const params = { page, per_page: 15 };
      if (debouncedBuscar.trim()) params.buscar = debouncedBuscar.trim();
      if (fechaDesde) params.fecha_desde = fechaDesde;
      if (fechaHasta) params.fecha_hasta = fechaHasta;
      if (filtroEstado && filtroEstado !== 'todas') params.estado = filtroEstado;
      
      const res = await api.inventario.compras.listar(params);
      const data = res.data;
      
      setCompras(data?.data ?? []);
      if (data?.meta) {
        setPagination({
          current_page: data.meta.current_page,
          last_page: data.meta.last_page,
          total: data.meta.total,
        });
      }
      // HIGH-3: actualizar KPIs con totales reales de todos los registros (no solo la página visible)
      if (data?.totales) {
        setTotalesGlobales({
          total_monto:    data.totales.total_monto ?? 0,
          promedio_monto: data.totales.promedio_monto ?? 0,
          cantidad_total: data.totales.cantidad_total ?? 0,
        });
      }
    } catch (err) {
      console.error(err);
      setError('No se pudieron cargar las compras desde el servidor.');
    } finally {
      setCargando(false);
    }
  }, [debouncedBuscar, fechaDesde, fechaHasta, filtroEstado, page, showToast]);

  const cargarSaldoCajasCerradas = useCallback(async () => {
    try {
      const res = await api.inventario.compras.saldoCajasCerradas();
      setSaldoCajasCerradas(res.data?.data ?? null);
    } catch {
      // Silencioso si no está disponible
    }
  }, []);

  useEffect(() => {
    cargarCompras();
    cargarSaldoCajasCerradas();
  }, [cargarCompras, cargarSaldoCajasCerradas]);

  // Actualizar fechaCompra con la fecha y hora actual exacta cada vez que se abre el modal de registro
  useEffect(() => {
    if (showCreateModal) {
      setFechaCompra(getLocalDateTimeString());
      cargarSaldoCajasCerradas();
    }
  }, [showCreateModal, cargarSaldoCajasCerradas]);

  // Debounced product search
  useEffect(() => {
    if (!busquedaProducto.trim()) {
      setProductosFiltrados([]);
      return;
    }

    let isCancelled = false;
    const delay = setTimeout(async () => {
      setBuscandoProductos(true);
      try {
        // Solo mostrar productos tipo 'stock' — las piezas únicas no aplican en compras de reabastecimiento
        const res = await api.inventario.productos.listar({ buscar: busquedaProducto.trim(), per_page: 20, tipo_manejo: 'stock' });
        if (!isCancelled) {
          const todos = res.data?.data ?? res.data ?? [];
          // Doble filtro en frontend por si el backend no soporta el param tipo_manejo
          setProductosFiltrados(todos.filter(p => p.tipo_manejo === 'stock'));
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!isCancelled) {
          setBuscandoProductos(false);
        }
      }
    }, 400);

    return () => {
      isCancelled = true;
      clearTimeout(delay);
    };
  }, [busquedaProducto]);

  // Load specific purchase detail
  const verDetalle = async (id) => {
    setSelectedCompraId(id);
    setCargandoDetalle(true);
    try {
      const res = await api.inventario.compras.obtener(id);
      setCompraDetalle(res.data?.data ?? res.data ?? null);
    } catch (err) {
      console.error(err);
      showToast('Error al cargar detalles de la compra', 'error');
    } finally {
      setCargandoDetalle(false);
    }
  };

  /**
   * Construye un "producto virtual" agrupando todos los ítems de la compra
   * para pasarlo a ImprimirEtiquetasModal.
   * - Ítems de stock se mapean a variantes_producto (con codigo_barra del detalle).
   * - Ítems de pieza_unica se mapean a piezas_unicas.
   */
  const abrirEtiquetasCompra = () => {
    if (!compraDetalle?.detalles?.length) return;

    const variantes = [];
    const piezas = [];

    compraDetalle.detalles.forEach((d) => {
      if (d.anulado) return;

      if (d.tipo_manejo === 'stock') {
        const qty = parseInt(d.cantidad || 1, 10);
        variantes.push({
          id_variante: d.id_detalle_compra || d.id_variante,
          id: d.id_detalle_compra || d.id_variante,
          codigo_barra: d.variante_codigo_barra || null,
          talla: d.variante_talla || null,
          talla_relacion: d.variante_talla ? { valor: d.variante_talla } : null,
          color: d.variante_color || null,
          color_nombre: d.variante_color || null,
          color_relacion: d.variante_color ? { nombre: d.variante_color } : null,
          stock_actual: isNaN(qty) || qty <= 0 ? 1 : qty,
          producto_nombre: d.producto_nombre,
        });
      } else if (d.tipo_manejo === 'pieza_unica') {
        piezas.push({
          id_pieza: d.id_pieza,
          id: d.id_pieza,
          codigo_barra: d.pieza_codigo_barra || null,
          talla: d.pieza_talla || null,
          color: d.pieza_color || null,
          color_nombre: d.pieza_color || null,
          estado: 'disponible',
        });
      }
    });

    // Nombre representativo: si solo hay un producto distinto, usar ese nombre
    const productosDistintos = [...new Set(compraDetalle.detalles.filter(d => !d.anulado).map(d => d.producto_nombre))];
    const nombreRepresentativo = productosDistintos.length === 1
      ? productosDistintos[0]
      : `Compra #CMP-${compraDetalle.compra?.id_compra ?? selectedCompraId}`;

    // Si hay ambos tipos, fusionar piezas como variantes para mostrarlas todas juntas
    if (variantes.length > 0 && piezas.length > 0) {
      piezas.forEach(p => {
        variantes.push({
          id_variante: `pieza-${p.id_pieza ?? p.id}`,
          id: `pieza-${p.id_pieza ?? p.id}`,
          codigo_barra: p.codigo_barra,
          talla: p.talla,
          talla_relacion: p.talla ? { valor: p.talla } : null,
          color: p.color,
          color_nombre: p.color_nombre,
          color_relacion: p.color ? { nombre: p.color } : null,
          stock_actual: 1,
        });
      });
    }

    const productoVirtual = {
      id_producto: null,
      nombre: nombreRepresentativo,
      nombre_p: nombreRepresentativo,
      marca: { nombre: 'GIANNA MODA' },
      tipo_manejo: variantes.length > 0 ? 'stock' : 'pieza_unica',
      variantes: variantes.length > 0 ? variantes : [],
      piezas_unicas: variantes.length === 0 && piezas.length > 0 ? piezas : [],
    };

    setEtiquetasCompraProductoVirtual(productoVirtual);
    setShowEtiquetasCompraModal(true);
  };

  // ── ANULAR Y REVERTIR COMPRA (SOLO ADMIN) ──
  const handleAbrirAnular = (compra) => {
    setCompraAAnular(compra);
    setMotivoAnulacion('');
    setShowAnularModal(true);
  };

  const handleConfirmarAnular = async (e) => {
    e.preventDefault();
    if (!motivoAnulacion.trim()) {
      showToast('Debe ingresar el motivo de anulación.', 'warning');
      return;
    }
    setProcesandoAnular(true);
    try {
      const cid = compraAAnular.id_compra ?? compraAAnular.id;
      await api.inventario.compras.anular(cid, motivoAnulacion.trim());
      showToast(`Compra #CMP-${cid} anulada y revertida con éxito.`, 'success');
      setShowAnularModal(false);
      setCompraAAnular(null);
      setMotivoAnulacion('');
      cargarCompras();
      cargarSaldoCajasCerradas();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Error al anular la compra.', 'error');
    } finally {
      setProcesandoAnular(false);
    }
  };

  // ── EDITAR COMPRA (SOLO ADMIN) ──
  const handleAbrirEditar = async (compra) => {
    const cid = compra.id_compra ?? compra.id;
    setCompraAEditar(compra);
    setCargandoDetalleEdicion(true);
    setShowEditModal(true);

    try {
      const res = await api.inventario.compras.obtener(cid);
      const data = res.data?.data ?? res.data;
      const c = data?.compra ?? compra;
      const items = (data?.detalles ?? []).map(d => ({
        id_detalle_compra: d.id_detalle_compra,
        producto_nombre: d.producto_nombre,
        variante_talla: d.variante_talla,
        variante_color: d.variante_color,
        pieza_codigo_barra: d.pieza_codigo_barra,
        tipo_manejo: d.tipo_manejo,
        cantidad: Number(d.cantidad || 1),
        precio_compra_unitario: Number(d.precio_compra_unitario || 0),
        subtotal: Number(d.subtotal || 0),
        anulado: Boolean(d.anulado),
      }));

      setEditFormData({
        fecha_compra: c.fecha_compra ? getLocalDateTimeString(new Date(c.fecha_compra)) : getLocalDateTimeString(),
        metodo_pago: c.metodo_pago || 'Efectivo',
        fuente_fondos: c.fuente_fondos || 'caja',
        notas: c.notas || '',
        detalles: items,
      });
    } catch (err) {
      console.error(err);
      showToast('Error al cargar datos de la compra para editar.', 'error');
      setShowEditModal(false);
    } finally {
      setCargandoDetalleEdicion(false);
    }
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    setProcesandoEditar(true);
    try {
      const cid = compraAEditar.id_compra ?? compraAEditar.id;
      const payload = {
        fecha_compra: editFormData.fecha_compra,
        metodo_pago: editFormData.metodo_pago,
        fuente_fondos: editFormData.fuente_fondos,
        notas: editFormData.notas,
        detalles: editFormData.detalles.map(d => ({
          id_detalle_compra: d.id_detalle_compra,
          cantidad: Math.max(1, parseInt(d.cantidad, 10) || 1),
          precio_compra_unitario: Math.max(0, parseFloat(d.precio_compra_unitario) || 0),
        })),
      };

      await api.inventario.compras.actualizar(cid, payload);
      showToast(`Compra #CMP-${cid} actualizada con éxito.`, 'success');
      setShowEditModal(false);
      setCompraAEditar(null);
      cargarCompras();
      cargarSaldoCajasCerradas();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Error al actualizar la compra.', 'error');
    } finally {
      setProcesandoEditar(false);
    }
  };

  const getVariantLabel = (v) => {
    const talla = v.talla_relacion?.valor ?? v.talla?.valor ?? v.talla ?? 'S/T';
    const color = v.color_relacion?.nombre ?? v.color?.nombre ?? v.color ?? 'S/C';
    return `Talla: ${talla} | Color: ${color} (Stock: ${v.stock_actual ?? 0})`;
  };

  // ── PROCESAR REGISTRO DE NUEVO PRODUCTO USANDO EL MODAL COMPLETO DE INVENTARIO ──
  const handleSaveProductFromCompras = async (e) => {
    e.preventDefault();
    if (!productForm.nombre_p.trim()) {
      showToast('El nombre del producto es obligatorio.', 'warning');
      return;
    }
    if (!productForm.precio_compra || Number(productForm.precio_compra) <= 0) {
      showToast('El precio de compra debe ser un valor positivo mayor a 0.', 'warning');
      return;
    }
    if (!productForm.precio_venta_base || Number(productForm.precio_venta_base) <= 0) {
      showToast('El precio de venta debe ser un valor positivo mayor a 0.', 'warning');
      return;
    }
    if (productForm.permite_alquiler && (!productForm.precio_alquiler_base || Number(productForm.precio_alquiler_base) <= 0)) {
      showToast('El precio de alquiler debe ser un valor positivo mayor a 0.', 'warning');
      return;
    }

    const permiteAlquilerVal = productForm.permite_alquiler;
    const tipoManejoVal = productForm.tipo_manejo;

    const formData = new FormData();
    if (productForm.id_categoria) formData.append('id_categoria', productForm.id_categoria);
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
    if (fotoFrente) formData.append('foto_frente', fotoFrente);
    if (fotoAtras) formData.append('foto_atras', fotoAtras);
    if (fotoCostado) formData.append('foto_costado', fotoCostado);
    if (fotoDetalle) formData.append('foto_detalle', fotoDetalle);
    if (productForm.id_marca) formData.append('id_marca', productForm.id_marca);

    setGuardandoProductoForm(true);
    setUploadProgress(0);

    try {
      const res = await api.inventario.productos.crear(formData, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(percent);
          }
        }
      });

      const created = res.data?.data || res.data;
      const productId = created.id;
      const matrizVars = getActiveCombinations();

      // Crear variantes de stock si fueron especificadas en la matriz
      if (matrizVars.length > 0 && tipoManejoVal === 'stock') {
        const promises = [];
        matrizVars.forEach(variant => {
          if (disabledCombos[variant.key]) return; // Omitir variantes deshabilitadas

          const tallaObj = sizeCatalog.find(s => s.valor === variant.talla);
          const colorObj = colorCatalog.find(c => c.nombre === variant.color);

          const varData = {
            id_producto: productId,
            id_talla: tallaObj ? (tallaObj.id || tallaObj.id_talla) : null,
            id_color: colorObj ? (colorObj.id || colorObj.id_color) : null,
            talla: variant.talla,
            color: variant.color,
            codigo_barra: null,
            stock_actual: 0, // Se inicializa en 0 para que la compra registre el incremento exacto sin duplicar
            precio_compra: parseFloat(productForm.precio_compra) || null,
            precio_venta: parseFloat(productForm.precio_venta_base) || null
          };
          promises.push(api.inventario.variantes.crear(varData));
        });
        await Promise.all(promises);
      }

      // Obtener el producto completo actualizado
      const detailRes = await api.inventario.productos.obtener(productId);
      const prodCompleto = detailRes.data?.data || detailRes.data || created;

      // ── Auto-registrar automáticamente en la lista de compras (detallesDraft) ──
      const lineasAñadidas = [];
      const costUnit = Number(productForm.precio_compra || productForm.precio_venta_base || 0);

      if (tipoManejoVal === 'stock') {
        const varsList = prodCompleto.variantes || [];
        if (varsList.length > 0) {
          varsList.forEach(v => {
            const vTalla = v.talla_relacion?.valor ?? v.talla?.valor ?? v.talla ?? null;
            const vColor = v.color_relacion?.nombre ?? v.color?.nombre ?? v.color ?? null;
            const comboKey = `${vTalla || 'Única'}_${vColor || 'Único'}`;
            const userQty = comboStock[comboKey] !== undefined && comboStock[comboKey] !== '' ? parseInt(comboStock[comboKey]) : 1;
            const cant = Math.max(1, userQty || 1);
            const pUnit = Number(v.precio_compra || costUnit);

            lineasAñadidas.push({
              id_producto: prodCompleto.id ?? prodCompleto.id_producto,
              producto_nombre: prodCompleto.nombre || prodCompleto.nombre_p,
              tipo_manejo: 'stock',
              id_variante: v.id_variante ?? v.id,
              variante_label: getVariantLabel(v),
              cantidad: cant,
              precio_compra_unitario: pUnit,
              subtotal: cant * pUnit
            });
          });
        }
      } else {
        // Para piezas únicas: Delegar la generación del código oficial (G + 9 dígitos) al generador unificado del backend
        const piezasArray = [];
        if (matrizVars.length > 0) {
          matrizVars.forEach((piece) => {
            const tallaObj = sizeCatalog.find(s => s.valor === piece.talla);
            const colorObj = colorCatalog.find(c => c.nombre === piece.color);
            piezasArray.push({
              codigo_barra: null,
              precio_compra_unitario: costUnit > 0 ? costUnit : 100,
              id_talla: tallaObj ? (tallaObj.id || tallaObj.id_talla) : null,
              id_color: colorObj ? (colorObj.id || colorObj.id_color) : null,
            });
          });
        } else {
          piezasArray.push({
            codigo_barra: null,
            precio_compra_unitario: costUnit > 0 ? costUnit : 100,
            id_talla: null,
            id_color: null,
          });
        }

        lineasAñadidas.push({
          id_producto: prodCompleto.id ?? prodCompleto.id_producto,
          producto_nombre: prodCompleto.nombre || prodCompleto.nombre_p,
          tipo_manejo: 'pieza_unica',
          piezas: piezasArray,
          subtotal: piezasArray.reduce((sum, p) => sum + p.precio_compra_unitario, 0)
        });
      }

      if (lineasAñadidas.length > 0) {
        setDetallesDraft(prev => [...prev, ...lineasAñadidas]);
        showToast(`Producto "${prodCompleto.nombre || prodCompleto.nombre_p}" creado e INCLUIDO AUTOMÁTICAMENTE en la orden de compra`, 'success');
        setProductoSeleccionado(null);
      } else {
        showToast(`Producto "${prodCompleto.nombre || prodCompleto.nombre_p}" creado exitosamente`, 'success');
        setProductoSeleccionado(prodCompleto);
      }

      setBusquedaProducto('');
      setProductosFiltrados([]);
      setShowNuevoProductoModal(false);

      // Reset form
      setProductForm({
        nombre_p: '',
        descripcion: '',
        id_categoria: '',
        tipo_manejo: 'stock',
        permite_alquiler: false,
        precio_compra: '',
        precio_venta_base: '',
        precio_alquiler_base: '',
        stock_minimo: '',
        id_marca: '',
      });
      setSelectedTallas([]);
      setSelectedColores([]);
      setColorTallasMap({});
      setSelectedSizeType('');
      setComboStock({});
      setFotoFrente(null);
      setFotoAtras(null);
      setFotoCostado(null);
      setFotoDetalle(null);
    } catch (err) {
      console.error(err);
      const errors = err.response?.data?.errors;
      const msg = errors ? Object.values(errors).flat().join(" ") : (err.response?.data?.message || "Error al registrar el producto.");
      showToast(msg, "error");
    } finally {
      setGuardandoProductoForm(false);
      setUploadProgress(null);
    }
  };

  const guardarNuevaTalla = async () => {
    const valTrim = nuevaTallaValor.trim();
    if (!valTrim) {
      showToast('Debe ingresar el valor de la talla.', 'warning');
      return;
    }
    const existe = tallas.some(t => String(t.valor).toLowerCase() === valTrim.toLowerCase());
    if (existe) {
      showToast(`La talla "${valTrim}" ya existe en el catálogo.`, 'warning');
      return;
    }

    setGuardandoNuevaTalla(true);
    try {
      await api.inventario.tallas.crear({ valor: valTrim });
      showToast('Talla creada exitosamente', 'success');
      await cargarCatalogosInventario();
      setNuevaTallaValor('');
      setShowNuevaTallaModal(false);
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Error al crear la talla', 'error');
    } finally {
      setGuardandoNuevaTalla(false);
    }
  };

  const guardarNuevoColor = async () => {
    const nomTrim = nuevoColorNombre.trim();
    if (!nomTrim) {
      showToast('Debe ingresar el nombre del color.', 'warning');
      return;
    }
    const existe = colores.some(c => String(c.nombre).toLowerCase() === nomTrim.toLowerCase());
    if (existe) {
      showToast(`El color "${nomTrim}" ya existe en el catálogo.`, 'warning');
      return;
    }

    setGuardandoNuevoColor(true);
    try {
      await api.inventario.colores.crear({
        nombre: nomTrim,
        codigo_hex: nuevoColorHex || '#000000'
      });
      showToast('Color creado exitosamente', 'success');
      await cargarCatalogosInventario();
      setNuevoColorNombre('');
      setNuevoColorHex('#000000');
      setShowNuevoColorModal(false);
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Error al crear el color', 'error');
    } finally {
      setGuardandoNuevoColor(false);
    }
  };



  // Centralizar selección de producto y auto-cargar precios registrados de compra y venta en los inputs
  const seleccionarProductoCompra = async (prod) => {
    if (!prod) return;
    
    // Extraer precios existentes del producto o sus variantes
    const rawCompra = prod.precio_compra ?? prod.precio_compra_base ?? (prod.variantes?.find(v => v.precio_compra != null)?.precio_compra);
    const rawVenta = prod.precio_venta_base ?? prod.precio_venta ?? (prod.variantes?.find(v => v.precio_venta != null)?.precio_venta);

    const initialCompra = (rawCompra !== null && rawCompra !== undefined && rawCompra !== '') ? String(rawCompra) : '';
    const initialVenta = (rawVenta !== null && rawVenta !== undefined && rawVenta !== '') ? String(rawVenta) : '';

    setProductoSeleccionado(prod);
    setProductosFiltrados([]);
    setBusquedaProducto('');
    setCompraSelectedColores([]);
    setCompraColorTallasMap({});
    setActiveSizeTypePerColorCompra({});
    setCompraCantidades({});
    setCompraPrecioUnitario(initialCompra);
    setCompraPrecioVenta(initialVenta);
    setBusquedaColorCompra('');

    // Cargar detalle completo del producto para asegurar que variantes y precios estén al día
    try {
      const prodId = prod.id || prod.id_producto;
      if (prodId) {
        const resDetalle = await api.inventario.productos.obtener(prodId);
        const prodCompleto = resDetalle.data?.data || resDetalle.data;
        if (prodCompleto) {
          setProductoSeleccionado(prodCompleto);
          const detailedCompra = prodCompleto.precio_compra ?? prodCompleto.precio_compra_base ?? (prodCompleto.variantes?.find(v => v.precio_compra != null)?.precio_compra) ?? '';
          const detailedVenta = prodCompleto.precio_venta_base ?? prodCompleto.precio_venta ?? (prodCompleto.variantes?.find(v => v.precio_venta != null)?.precio_venta) ?? '';
          if (detailedCompra !== '' && detailedCompra !== null && detailedCompra !== undefined) {
            setCompraPrecioUnitario(String(detailedCompra));
          }
          if (detailedVenta !== '' && detailedVenta !== null && detailedVenta !== undefined) {
            setCompraPrecioVenta(String(detailedVenta));
          }
        }
      }
    } catch {
      // Fallback: mantener datos ya precargados del listado
    }
  };

  // ── Búsqueda y Escaneo por Nombre de Prenda o Código QR / Barras ───────────
  const handleScanOrSearchCodigo = async (codigoStr) => {
    const term = codigoStr ? codigoStr.trim() : '';
    if (!term) return;

    setBuscandoProductos(true);
    try {
      const resCodigo = await api.inventario.productos.buscarPorCodigo(term);
      const prodEncontrado = resCodigo.data?.data ?? resCodigo.data;

      if (prodEncontrado && prodEncontrado.id && prodEncontrado.tipo_manejo === 'stock') {
        await seleccionarProductoCompra(prodEncontrado);
        showToast(`Producto "${prodEncontrado.nombre}" detectado por escáner`, 'success');
        return;
      } else if (prodEncontrado && prodEncontrado.tipo_manejo === 'pieza_unica') {
        showToast('Las piezas únicas no se reabastecen por esta vía. Usá "Registrar Nuevo Producto".', 'warning');
        setBuscandoProductos(false);
        return;
      }
    } catch {
      // No fue coincidencia exacta por código de barras; intentar listado por nombre
    }

    try {
      const res = await api.inventario.productos.listar({ buscar: term, per_page: 20, tipo_manejo: 'stock' });
      const list = (res.data?.data ?? res.data ?? []).filter(p => p.tipo_manejo === 'stock');
      setProductosFiltrados(list);
      if (list.length === 1) {
        await seleccionarProductoCompra(list[0]);
        showToast(`Producto "${list[0].nombre}" seleccionado`, 'info');
      } else if (list.length === 0) {
        showToast(`No se encontraron productos de stock con "${term}"`, 'warning');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setBuscandoProductos(false);
    }
  };

  // Helpers para matriz Color -> Talla -> Cantidades en compras (igual a Inventario)
  const getActiveSizeTypeForColorCompra = (colorName) => {
    if (activeSizeTypePerColorCompra[colorName]) return activeSizeTypePerColorCompra[colorName];
    const types = Object.keys(groupedSizes);
    return types.length > 0 ? types[0] : '';
  };

  const setActiveSizeTypeForColorCompra = (colorName, type) => {
    setActiveSizeTypePerColorCompra(prev => ({ ...prev, [colorName]: type }));
  };

  const toggleCompraColor = (colorName) => {
    if (compraSelectedColores.includes(colorName)) {
      setCompraSelectedColores(prev => prev.filter(c => c !== colorName));
      setCompraColorTallasMap(prev => {
        const copy = { ...prev };
        delete copy[colorName];
        return copy;
      });
    } else {
      setCompraSelectedColores(prev => [...prev, colorName]);
      setCompraColorTallasMap(prev => ({
        ...prev,
        [colorName]: prev[colorName] || []
      }));
    }
  };

  const toggleTallaForColorCompra = (colorName, tallaVal) => {
    const currentTallas = compraColorTallasMap[colorName] || [];
    const isSelected = currentTallas.includes(tallaVal);
    const nextTallas = isSelected
      ? currentTallas.filter(t => t !== tallaVal)
      : [...currentTallas, tallaVal];

    setCompraColorTallasMap(prev => ({
      ...prev,
      [colorName]: nextTallas
    }));

    const comboKey = `${tallaVal}_${colorName}`;
    if (!isSelected && (compraCantidades[comboKey] === undefined || compraCantidades[comboKey] === '')) {
      setCompraCantidades(prev => ({
        ...prev,
        [comboKey]: '1'
      }));
    }
  };

  const handleStockChangeCompra = (comboKey, value) => {
    if (value === '') {
      setCompraCantidades(prev => ({ ...prev, [comboKey]: '' }));
      return;
    }
    const valInt = parseInt(value, 10);
    if (!isNaN(valInt) && valInt >= 0) {
      setCompraCantidades(prev => ({
        ...prev,
        [comboKey]: String(valInt)
      }));
    }
  };

  const handleIncrementStockCompra = (comboKey) => {
    const current = parseInt(compraCantidades[comboKey] ?? '1') || 0;
    setCompraCantidades(prev => ({
      ...prev,
      [comboKey]: String(current + 1)
    }));
  };

  const handleDecrementStockCompra = (comboKey) => {
    const current = parseInt(compraCantidades[comboKey] ?? '1') || 0;
    if (current > 1) {
      setCompraCantidades(prev => ({
        ...prev,
        [comboKey]: String(current - 1)
      }));
    }
  };

  const getColorSubtotalCompra = (colorName) => {
    const tallasForColor = compraColorTallasMap[colorName] || [];
    if (tallasForColor.length === 0) {
      const key = `Única_${colorName}`;
      return parseInt(compraCantidades[key] ?? '1') || 1;
    }
    return tallasForColor.reduce((sum, tallaVal) => {
      const key = `${tallaVal}_${colorName}`;
      return sum + (parseInt(compraCantidades[key] ?? '1') || 0);
    }, 0);
  };

  // Combos activos estructurados
  const getCombosActivos = () => {
    if (compraSelectedColores.length === 0) return [];
    const combos = [];
    compraSelectedColores.forEach(colorName => {
      const assignedTallas = compraColorTallasMap[colorName] || [];
      if (assignedTallas.length > 0) {
        assignedTallas.forEach(talla => {
          const key = `${talla}_${colorName}`;
          combos.push({ key, talla, color: colorName });
        });
      } else {
        const key = `Única_${colorName}`;
        combos.push({ key, talla: null, color: colorName });
      }
    });
    return combos;
  };

  const resetCompraForm = () => {
    setProductoSeleccionado(null);
    setBusquedaProducto('');
    setCompraSelectedColores([]);
    setCompraColorTallasMap({});
    setActiveSizeTypePerColorCompra({});
    setCompraCantidades({});
    setCompraPrecioUnitario('');
    setCompraPrecioVenta('');
    setBusquedaColorCompra('');
  };

  // Add line items to draft — genera una línea por cada combo talla×color
  const agregarLineaDraft = () => {
    if (!productoSeleccionado) {
      showToast('Debe seleccionar un producto.', 'warning');
      return;
    }

    const precNum = Number(compraPrecioUnitario);
    if (isNaN(precNum) || precNum <= 0) {
      showToast('El precio unitario de compra debe ser mayor a 0 Bs.', 'warning');
      return;
    }

    const combos = getCombosActivos();
    if (combos.length === 0) {
      showToast('Debe seleccionar al menos una talla o color para agregar stock.', 'warning');
      return;
    }

    // Validar que todas las cantidades sean válidas
    for (const combo of combos) {
      const cant = Number(compraCantidades[combo.key] ?? 1);
      if (!Number.isInteger(cant) || cant <= 0) {
        const label = [combo.talla && `Talla ${combo.talla}`, combo.color && `Color ${combo.color}`].filter(Boolean).join(' / ');
        showToast(`Cantidad inválida para ${label || 'la combinación'}. Debe ser un entero > 0.`, 'warning');
        return;
      }
    }

    const variantes = productoSeleccionado.variantes ?? [];
    let lineasAgregadas = 0;

    combos.forEach(combo => {
      const cant = Number(compraCantidades[combo.key] ?? 1);

      // Buscar variante existente que coincida con talla y color
      const varExistente = variantes.find(v => {
        const vTalla = v.talla_relacion?.valor ?? v.talla?.valor ?? (typeof v.talla === 'string' ? v.talla : null) ?? null;
        const vColor = v.color_relacion?.nombre ?? v.color?.nombre ?? (typeof v.color === 'string' ? v.color : null) ?? v.color_nombre ?? null;
        const matchTalla = combo.talla ? (vTalla && String(vTalla).trim().toLowerCase() === String(combo.talla).trim().toLowerCase()) : !vTalla;
        const matchColor = combo.color ? (vColor && String(vColor).trim().toLowerCase() === String(combo.color).trim().toLowerCase()) : !vColor;
        return matchTalla && matchColor;
      });

      const comboLabel = [combo.talla && `Talla: ${combo.talla}`, combo.color && `Color: ${combo.color}`].filter(Boolean).join(' | ') || 'Sin variante';

      const precVentaNum = compraPrecioVenta ? Number(compraPrecioVenta) : null;

      const tallaObj = tallas.find(t => combo.talla && String(t.valor).trim().toLowerCase() === String(combo.talla).trim().toLowerCase());
      const colorObj = colores.find(c => combo.color && String(c.nombre).trim().toLowerCase() === String(combo.color).trim().toLowerCase());
      const idTallaResolved = tallaObj ? (tallaObj.id_talla ?? tallaObj.id) : null;
      const idColorResolved = colorObj ? (colorObj.id_color ?? colorObj.id) : null;

      if (varExistente) {
        // Variante ya existe → sumar stock
        const varIdResolved = varExistente.id_variante ?? varExistente.id;
        const idxExistente = detallesDraft.findIndex(d => d.tipo_manejo === 'stock' && d.id_variante === varIdResolved);
        if (idxExistente >= 0) {
          setDetallesDraft(prev => prev.map((item, idx) => {
            if (idx !== idxExistente) return item;
            const nuevaCant = item.cantidad + cant;
            return {
              ...item,
              cantidad: nuevaCant,
              precio_compra_unitario: precNum,
              precio_venta: precVentaNum ?? item.precio_venta,
              id_talla: idTallaResolved ?? item.id_talla,
              id_color: idColorResolved ?? item.id_color,
              talla: combo.talla ?? item.talla,
              color: combo.color ?? item.color,
              subtotal: nuevaCant * precNum
            };
          }));
        } else {
          const label = getVariantLabel(varExistente);
          setDetallesDraft(prev => [...prev, {
            id_producto: productoSeleccionado.id ?? productoSeleccionado.id_producto,
            producto_nombre: productoSeleccionado.nombre,
            tipo_manejo: 'stock',
            id_variante: varIdResolved,
            variante_label: label,
            es_variante_nueva: false,
            id_talla: idTallaResolved,
            id_color: idColorResolved,
            talla: combo.talla,
            color: combo.color,
            cantidad: cant,
            precio_compra_unitario: precNum,
            precio_venta: precVentaNum,
            subtotal: cant * precNum,
          }]);
        }
      } else {
        // Variante nueva → el backend la crea con código autogenerado
        setDetallesDraft(prev => [...prev, {
          id_producto: productoSeleccionado.id,
          producto_nombre: productoSeleccionado.nombre,
          tipo_manejo: 'stock',
          id_variante: null,
          variante_label: `${comboLabel} (NUEVA)`,
          es_variante_nueva: true,
          id_talla: idTallaResolved,
          id_color: idColorResolved,
          talla: combo.talla,
          color: combo.color,
          cantidad: cant,
          precio_compra_unitario: precNum,
          precio_venta: precVentaNum,
          subtotal: cant * precNum,
        }]);
      }
      lineasAgregadas++;
    });

    if (lineasAgregadas > 0) {
      showToast(`${lineasAgregadas} línea(s) agregada(s) a la orden de compra`, 'success');
    }
    resetCompraForm();
  };

  const removerLineaDraft = (index) => {
    setDetallesDraft(prev => prev.filter((_, i) => i !== index));
  };

  const totalGeneralDraft = detallesDraft.reduce((acc, curr) => acc + curr.subtotal, 0);

  // Submit purchase to backend
  const registrarCompra = async () => {
    if (detallesDraft.length === 0) {
      showToast('Debe agregar al menos un ítem a la orden de compra antes de guardar.', 'warning');
      return;
    }

    if (!fechaCompra) {
      showToast('Debe seleccionar la fecha y hora de la compra.', 'warning');
      return;
    }

    const ahora = new Date();
    const fechaSeleccionada = new Date(fechaCompra);
    // Margen de 2 minutos por posibles variaciones de reloj
    if (fechaSeleccionada.getTime() > ahora.getTime() + 120000) {
      showToast('La fecha y hora de la compra no puede ser futura.', 'warning');
      return;
    }

    if (!metodoPago) {
      showToast('Debe seleccionar un método de pago válido.', 'warning');
      return;
    }

    if (fuenteFondos === 'caja' && saldoCajasCerradas !== null) {
      const totalCents = Math.round(Number(totalGeneralDraft || 0) * 100);
      const saldoCents = Number(
        saldoCajasCerradas.saldo_disponible_cents ??
        Math.round(Number(saldoCajasCerradas.saldo_disponible ?? 0) * 100)
      );
      if (totalCents > saldoCents) {
        showToast(
          `Fondos insuficientes en cajas cerradas. Disponible: ${fmt(saldoCajasCerradas.saldo_disponible)} | Total compra: ${fmt(totalGeneralDraft)}`,
          'warning'
        );
        return;
      }
    }

    const payload = {
      metodo_pago: metodoPago,
      fuente_fondos: fuenteFondos,
      fecha_compra: fechaCompra,
      notas: notas ? notas.trim() : null,
      detalles: detallesDraft.map(d => {
        if (d.tipo_manejo === 'pieza_unica') {
          return {
            id_producto: d.id_producto,
            piezas: d.piezas,
          };
        }
        return {
          id_producto: d.id_producto,
          id_variante: d.es_variante_nueva ? null : d.id_variante,
          id_talla: d.id_talla ?? null,
          id_color: d.id_color ?? null,
          talla: d.talla ?? null,
          color: d.color ?? null,
          cantidad: d.cantidad,
          precio_compra_unitario: d.precio_compra_unitario,
          precio_venta: d.precio_venta ?? null,
        };
      })
    };

    try {
      // LOW-2: usar guardandoCompra (no cargando) para no bloquear la tabla mientras se guarda
      setGuardandoCompra(true);
      const res = await api.inventario.compras.crear(payload);
      if (res.data?.success) {
        showToast('Compra registrada exitosamente', 'success');
        setMetodoPago('Efectivo');
        setFuenteFondos('caja');
        setNotas('');
        setDetallesDraft([]);
        setShowCreateModal(false);
        setPage(1);
        cargarCompras();
        cargarSaldoCajasCerradas();
      } else {
        showToast(res.data?.message || 'Error al guardar la compra', 'error');
      }
    } catch (err) {
      console.error(err);
      const errorMsg = err.response?.data?.message || 'Error al conectar con el servidor para registrar la compra.';
      showToast(errorMsg, 'error');
    } finally {
      setGuardandoCompra(false); // LOW-2: siempre rehabilitar el botón
    }
  };

  // HIGH-3: KPIs ahora vienen del servidor (totalesGlobales) — no calculados sobre la página visible
  // Eliminados: totalMes y montoPromedio calculados con .reduce() sobre compras[]

  return (
    <div className="space-y-3 font-sans select-none">
      
      {/* Encabezado de la página */}
      <SectionHeader
        title="Compras a Proveedores"
        subtitle="Módulo de abastecimiento de stock y registro de prendas físicas únicas."
        icon={ShoppingBag}
        breadcrumbs={[
          { label: 'Dashboard', path: '/admin/dashboard' },
          { label: 'Compras', path: '/admin/compras' }
        ]}
      />

      {/* ── KPIs RESUMEN RÁPIDO ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* HIGH-3: KPIs usan totalesGlobales del servidor — correctos sin importar la página visible */}
        <Card className="p-4 bg-white border border-neutral-200/80 shadow-2xs">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
              <ShoppingBag size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Total Abastecido</span>
              <strong className="text-lg font-black text-neutral-800 font-mono block">{fmt(totalesGlobales.total_monto)}</strong>
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border border-neutral-200/80 shadow-2xs">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
              <Layers size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Órdenes Registradas</span>
              <strong className="text-lg font-black text-neutral-800 font-mono block">{totalesGlobales.cantidad_total} compras</strong>
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border border-neutral-200/80 shadow-2xs">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <Package size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Promedio por Compra</span>
              <strong className="text-lg font-black text-neutral-800 font-mono block">{fmt(totalesGlobales.promedio_monto)}</strong>
            </div>
          </div>
        </Card>
      </div>

      {/* ── BARRA DE HERRAMIENTAS Y REGISTRO ── */}
      <Card className="p-4 bg-white border border-neutral-200/80 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Buscador & Filtros de Fecha */}
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-3 text-neutral-400" />
              <input
                type="text"
                value={buscar}
                onChange={(e) => { setBuscar(e.target.value); setPage(1); }}
                placeholder="Buscar por nro compra, notas..."
                className="w-full pl-9 pr-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] font-semibold"
              />
            </div>

            <div className="flex items-center space-x-1">
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => { setFechaDesde(e.target.value); setPage(1); }}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24]"
                title="Fecha Desde"
              />
              <span className="text-xs text-neutral-400 font-bold">-</span>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => { setFechaHasta(e.target.value); setPage(1); }}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24]"
                title="Fecha Hasta"
              />
            </div>

            {/* Selector de Estado */}
            <select
              value={filtroEstado}
              onChange={(e) => { setFiltroEstado(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 border border-neutral-200 bg-neutral-50 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] font-semibold text-neutral-700 cursor-pointer"
            >
              <option value="todas">Todos los Estados</option>
              <option value="completada">Completadas (Activas)</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>

          {/* Botón Principal Registrar Compra */}
          <Button
            onClick={() => {
              setFechaCompra(getLocalDateTimeString());
              setShowCreateModal(true);
            }}
            className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-2 shadow-md shadow-[#E31E24]/20 transition-all shrink-0 cursor-pointer"
          >
            <Plus size={16} />
            <span>Registrar Nueva Compra</span>
          </Button>
        </div>

        {/* ── TABLA DE HISTORIAL DE COMPRAS ── */}
        {cargando ? (
          <div className="flex flex-col items-center justify-center py-16 text-neutral-400">
            <Loader2 size={24} className="animate-spin mb-2" />
            <span className="text-xs font-semibold">Cargando ordenes de compra...</span>
          </div>
        ) : error ? (
          <div className="p-4 bg-rose-50 text-rose-700 text-xs rounded-xl border border-rose-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
            <button onClick={cargarCompras} className="font-bold underline">Reintentar</button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto border border-neutral-100 rounded-xl">
              <table className="w-full text-left border-collapse text-xs font-sans">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Estado</th>
                    <th className="py-2.5 px-3">Fecha Compra</th>
                    <th className="py-2.5 px-3">Método Pago</th>
                    <th className="py-2.5 px-3">Registrado Por</th>
                    <th className="py-2.5 px-3 text-right">Monto Total</th>
                    <th className="py-2.5 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {compras.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-400 font-medium">
                        No hay compras registradas en este período.
                      </td>
                    </tr>
                  ) : (
                    compras.map((c) => {
                      const compraId = c.id_compra ?? c.id;
                      const esAnulada = c.estado === 'anulada';
                      return (
                        <tr
                          key={compraId}
                          className={`border-b border-neutral-100 transition-colors font-semibold ${
                            esAnulada
                              ? 'bg-rose-50/25 text-neutral-400 hover:bg-rose-50/40'
                              : 'hover:bg-neutral-50/50 text-neutral-800'
                          }`}
                        >
                          <td className="py-3 px-3 font-mono">
                            <span className={`font-black ${esAnulada ? 'line-through text-neutral-400' : 'text-neutral-900'}`}>
                              #CMP-{compraId}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {esAnulada ? (
                              <Badge variant="danger" className="text-[9px] py-0.5 px-2 font-bold uppercase tracking-wide">
                                Anulada
                              </Badge>
                            ) : (
                              <Badge variant="success" className="text-[9px] py-0.5 px-2 font-bold uppercase tracking-wide">
                                Completada
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <span className={`block ${esAnulada ? 'line-through text-neutral-400' : 'text-neutral-800 font-bold'}`}>
                              {formatFechaHora(c.fecha_compra ?? c.creado_en)}
                            </span>
                            {(() => {
                              if (!c.creado_en || !c.fecha_compra) return null;
                              const dCompra = new Date(c.fecha_compra);
                              const dReg = new Date(c.creado_en);
                              if (isNaN(dCompra.getTime()) || isNaN(dReg.getTime())) return null;
                              const esDiferenteDia = dCompra.toLocaleDateString() !== dReg.toLocaleDateString();
                              if (!esDiferenteDia) return null;
                              return <span className="text-[9px] text-neutral-400 block">Reg: {formatFechaHora(c.creado_en)}</span>;
                            })()}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-col gap-1 items-start">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${esAnulada ? 'bg-neutral-100 text-neutral-400' : 'bg-neutral-100 text-neutral-700'}`}>
                                {c.metodo_pago}
                              </span>
                              {c.fuente_fondos === 'capital_propio' && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-50 text-purple-700 border border-purple-200">
                                  Capital Propio
                                </span>
                              )}
                              {c.fuente_fondos === 'credito_proveedor' && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                                  Crédito Proveedor
                                </span>
                              )}
                              {(!c.fuente_fondos || c.fuente_fondos === 'caja') && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Cajas Cerradas
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`py-3 px-3 ${esAnulada ? 'text-neutral-400 line-through' : 'text-neutral-600'}`}>
                            {c.usuario_nombre ?? 'Administrador'}
                          </td>
                          <td className={`py-3 px-3 text-right font-black font-mono ${esAnulada ? 'line-through text-neutral-400' : 'text-neutral-900'}`}>
                            {fmt(c.monto_total)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center space-x-1.5">
                              <button
                                onClick={() => verDetalle(compraId)}
                                className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer inline-flex items-center font-bold text-[10px]"
                                title="Ver Detalle Completo"
                              >
                                <Eye size={13} />
                              </button>
                              {esAdmin && !esAnulada && (
                                <>
                                  <button
                                    onClick={() => handleAbrirEditar(c)}
                                    className="p-1.5 bg-amber-50 text-amber-600 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer inline-flex items-center font-bold text-[10px]"
                                    title="Editar Compra (Solo Administrador)"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    onClick={() => handleAbrirAnular(c)}
                                    className="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer inline-flex items-center font-bold text-[10px]"
                                    title="Anular y Revertir Compra (Solo Administrador)"
                                  >
                                    <RotateCcw size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            {pagination.last_page > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-neutral-100 mt-4 text-xs font-semibold text-neutral-500">
                <span>Total: {pagination.total} registros</span>
                <div className="flex items-center space-x-2">
                  <button
                    disabled={Number(page) <= 1}
                    onClick={() => setPage(p => Math.max(1, Number(p) - 1))}
                    className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 disabled:opacity-50 disabled:hover:bg-transparent transition-all cursor-pointer"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="text-neutral-700">Pág. {Number(page)} de {Math.max(1, Number(pagination.last_page || 1))}</span>
                  <button
                    disabled={Number(page) >= Math.max(1, Number(pagination.last_page || 1))}
                    onClick={() => setPage(p => Math.min(Math.max(1, Number(pagination.last_page || 1)), Number(p) + 1))}
                    className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 disabled:opacity-50 disabled:hover:bg-transparent transition-all cursor-pointer"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* ── MODAL 1: DETALLE DE COMPRA ── */}
      <Modal
        isOpen={!!selectedCompraId}
        onClose={() => { setSelectedCompraId(null); setCompraDetalle(null); }}
        size="3xl"
        header={
          <div className="p-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50 rounded-t-3xl">
            <div>
              <h3 className="text-sm font-black text-neutral-800 tracking-tight uppercase">
                Detalles de la Compra #CMP-{selectedCompraId}
              </h3>
              {compraDetalle?.compra && (
                <p className="text-[10px] text-neutral-400 font-bold mt-0.5">
                  Registrada el: {formatFechaHora(compraDetalle.compra.creado_en ?? compraDetalle.compra.fecha_compra)} | Comprador: {compraDetalle.compra.usuario_nombre}
                </p>
              )}
            </div>
            <button
              onClick={() => { setSelectedCompraId(null); setCompraDetalle(null); }}
              className="w-8 h-8 rounded-lg hover:bg-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex items-center justify-between w-full gap-3">
            {compraDetalle?.detalles?.some(d => !d.anulado) && (
              <Button
                onClick={abrirEtiquetasCompra}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-2 cursor-pointer shadow-md shadow-emerald-600/20"
              >
                <Barcode size={15} />
                <span>Imprimir Etiquetas</span>
              </Button>
            )}
            <Button
              onClick={() => { setSelectedCompraId(null); setCompraDetalle(null); }}
              className="bg-neutral-800 hover:bg-neutral-900 text-white font-bold text-xs py-2 px-4 rounded-xl cursor-pointer ml-auto"
            >
              Cerrar Ventana
            </Button>
          </div>
        }
      >
        {cargandoDetalle ? (
          <div className="flex flex-col items-center justify-center py-20 text-neutral-400">
            <Loader2 size={24} className="animate-spin mb-2" />
            <span className="text-xs font-semibold">Cargando detalles de compra...</span>
          </div>
        ) : (
          compraDetalle && (
            <div className="space-y-4 font-sans text-xs">
              {compraDetalle.compra.estado === 'anulada' && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 space-y-1">
                  <div className="flex items-center space-x-1.5 font-bold text-xs">
                    <AlertTriangle size={15} className="text-rose-600 shrink-0" />
                    <span className="uppercase tracking-wide">Esta orden de compra fue ANULADA y su stock revertido</span>
                  </div>
                  <p className="text-[11px] text-rose-700">
                    <strong>Motivo:</strong> {compraDetalle.compra.motivo_anulacion || 'Sin motivo registrado'}
                  </p>
                  {compraDetalle.compra.fecha_anulacion && (
                    <p className="text-[10px] text-rose-500 font-mono">
                      Anulada el: {formatFechaHora(compraDetalle.compra.fecha_anulacion)} {compraDetalle.compra.usuario_anulacion_nombre ? `por ${compraDetalle.compra.usuario_anulacion_nombre}` : ''}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-neutral-50 p-3.5 rounded-xl border border-neutral-200/50">
                <div>
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Método de Pago</span>
                  <strong className="text-neutral-700 text-xs mt-0.5 block capitalize">{compraDetalle.compra.metodo_pago}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Fuente de Fondos</span>
                  <strong className="text-neutral-700 text-xs mt-0.5 block capitalize">
                      {compraDetalle.compra.fuente_fondos === 'capital_propio'
                        ? 'Capital Propio / Dueña'
                        : compraDetalle.compra.fuente_fondos === 'credito_proveedor'
                        ? 'Crédito Proveedor'
                        : 'Cajas Cerradas (Dinero de Cierres)'}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">Total Operación</span>
                  <strong className="text-neutral-900 text-xs font-black mt-0.5 block">{fmt(compraDetalle.compra.monto_total)}</strong>
                </div>
              </div>

              {compraDetalle.compra.notas && (
                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider flex items-center space-x-1 mb-1">
                    <Info size={12} />
                    <span>Notas Generales:</span>
                  </span>
                  <p className="text-neutral-600 font-semibold">{compraDetalle.compra.notas}</p>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="font-extrabold text-neutral-800 border-b border-neutral-100 pb-1 text-xs">Líneas de Compra</h4>
                <div className="overflow-x-auto border border-neutral-100 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Producto</th>
                        <th className="py-2.5 px-3">Tipo</th>
                        <th className="py-2.5 px-3">Detalle Técnico</th>
                        <th className="py-2.5 px-3 text-center">Cantidad</th>
                        <th className="py-2.5 px-3 text-right">Precio Unitario</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {compraDetalle.detalles?.map((d, index) => (
                        <tr key={index} className="border-b border-neutral-100 hover:bg-neutral-50/20 font-semibold">
                          <td className="py-3 px-3 text-neutral-800 font-bold">{d.producto_nombre}</td>
                          <td className="py-3 px-3">
                            <Badge className={d.tipo_manejo === 'stock' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}>
                              {d.tipo_manejo === 'stock' ? 'STOCK' : 'P. UNICA'}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-neutral-600 font-medium text-[11px]">
                            {d.tipo_manejo === 'stock' ? (
                              <span>
                                {[
                                  d.variante_talla && `Talla: ${d.variante_talla}`,
                                  d.variante_color && `Color: ${d.variante_color}`
                                ].filter(Boolean).join(' | ') || 'Estándar / Sin variante'}
                              </span>
                            ) : (
                              <span>
                                Cod: <strong className="font-mono text-neutral-800">{d.pieza_codigo_barra}</strong>
                                {[
                                  d.pieza_talla && `Talla: ${d.pieza_talla}`,
                                  d.pieza_color && `Color: ${d.pieza_color}`
                                ].filter(Boolean).length > 0 && (
                                  ` (${[
                                    d.pieza_talla && `Talla: ${d.pieza_talla}`,
                                    d.pieza_color && `Color: ${d.pieza_color}`
                                  ].filter(Boolean).join(' | ')})`
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center text-neutral-700">{d.cantidad}</td>
                          <td className="py-3 px-3 text-right text-neutral-600">{fmt(d.precio_compra_unitario)}</td>
                          <td className="py-3 px-3 text-right text-neutral-900 font-black">{fmt(d.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )
        )}
      </Modal>

      {/* ── MODAL 2: REGISTRAR NUEVA COMPRA ── */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        size="4xl"
        header={
          <div className="p-4 sm:p-5 border-b border-neutral-100 flex items-center justify-between bg-white rounded-t-3xl font-sans">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-[#E31E24] text-white flex items-center justify-center shadow-sm shadow-[#E31E24]/30 shrink-0">
                <ShoppingBag size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900 tracking-tight">
                  Registrar Orden de Compra y Abastecimiento
                </h3>
                <p className="text-xs text-neutral-400 font-medium mt-0.5">
                  Completa la información para registrar una nueva orden de compra.
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowCreateModal(false)}
              className="w-8 h-8 rounded-full border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex flex-col sm:flex-row items-center justify-between w-full font-sans gap-3">
            {/* Box Total Calculado (Izquierda) */}
            <div className="flex items-center space-x-3 p-2.5 px-4 bg-rose-50/70 border border-rose-100 rounded-2xl w-full sm:w-auto">
              <div className="w-9 h-9 rounded-xl bg-[#E31E24] text-white flex items-center justify-center shadow-xs shrink-0">
                <Calculator size={18} />
              </div>
              <div>
                <span className="text-[9px] font-black text-neutral-400 uppercase tracking-wider block">TOTAL CALCULADO</span>
                <strong className="text-[#E31E24] text-base font-black font-mono block leading-tight">{fmt(totalGeneralDraft)}</strong>
                <span className="text-[9px] text-neutral-400 font-medium block">El total se actualizará automáticamente</span>
              </div>
            </div>

            {/* Botones de Acción (Derecha) */}
            <div className="flex items-center space-x-3 w-full sm:w-auto justify-end">
              <Button
                variant="outline"
                onClick={() => setShowCreateModal(false)}
                className="px-5 py-2.5 rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 flex items-center space-x-1.5 cursor-pointer"
              >
                <X size={15} />
                <span>Cancelar</span>
              </Button>
              <Button
                variant="primary"
                onClick={registrarCompra}
                disabled={detallesDraft.length === 0 || guardandoCompra}
                className="px-6 py-2.5 rounded-xl bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs flex items-center space-x-2 shadow-md shadow-[#E31E24]/20 cursor-pointer disabled:opacity-50"
              >
                {guardandoCompra ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Registrando Compra...</span>
                  </>
                ) : (
                  <>
                    <Save size={15} />
                    <span>Guardar y Registrar Compra</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        }
      >
        {/* Form Cabecera */}
        <div className="space-y-4 font-sans text-xs">
          {/* Card 1: Datos de Cabecera (Fuente Fondos, Método Pago, Fecha) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-neutral-200/80 shadow-2xs">
            <div className="space-y-1">
              <label className="text-[10px] font-black text-neutral-500 uppercase tracking-wider block">FUENTE DE FONDOS</label>
              <div className="relative flex items-center">
                <Wallet size={15} className="absolute left-3 text-emerald-600 pointer-events-none" />
                <select
                  value={fuenteFondos}
                  onChange={(e) => setFuenteFondos(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 border border-neutral-200 rounded-xl text-xs font-bold text-neutral-800 bg-white focus:outline-none focus:border-[#E31E24]"
                >
                  <option value="caja">Cajas Cerradas (Dinero de Cierres)</option>
                  <option value="capital_propio">Capital Propio / Dueña (NO afecta Caja)</option>
                  <option value="credito_proveedor">Crédito Proveedor (NO afecta Caja)</option>
                </select>
              </div>
              <span className="text-[10px] text-neutral-500 font-medium block">
                {fuenteFondos === 'caja'
                  ? 'Descuenta de cajas cerradas.'
                  : 'No afecta el saldo de cajas cerradas.'}
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-neutral-500 uppercase tracking-wider block">MÉTODO DE PAGO</label>
              <div className="relative flex items-center">
                <CreditCard size={15} className="absolute left-3 text-rose-500 pointer-events-none" />
                <select
                  value={metodoPago}
                  onChange={(e) => setMetodoPago(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 border border-neutral-200 rounded-xl text-xs font-bold text-neutral-800 bg-white focus:outline-none focus:border-[#E31E24]"
                >
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia / QR</option>
                  <option value="Tarjeta">Tarjeta</option>
                  <option value="Crédito Proveedor">Crédito Proveedor</option>
                </select>
              </div>
              <span className="text-[10px] text-neutral-400 font-medium block">Forma de pago utilizada.</span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-neutral-500 uppercase tracking-wider block">FECHA Y HORA DE COMPRA / VIAJE</label>
                <button
                  type="button"
                  onClick={() => setFechaCompra(getLocalDateTimeString())}
                  className="text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer transition-colors"
                  title="Fijar en fecha y hora actual"
                >
                  Fijar Ahora
                </button>
              </div>
              <div className="relative flex items-center">
                <Calendar size={15} className="absolute left-3 text-rose-500 pointer-events-none" />
                <input
                  type="datetime-local"
                  value={fechaCompra}
                  onChange={(e) => setFechaCompra(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-neutral-200 rounded-xl text-xs font-bold text-neutral-800 bg-white focus:outline-none focus:border-[#E31E24]"
                />
              </div>
              <span className="text-[10px] text-neutral-400 font-medium block">Fecha y hora en que se realizó la compra o viaje.</span>
            </div>
          </div>

          {/* Card 2: Agregar Producto a la Orden */}
          <div className="border border-neutral-200/80 rounded-2xl p-4 space-y-4 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-6 h-6 rounded-full bg-[#E31E24] text-white flex items-center justify-center shadow-2xs">
                  <Package size={13} />
                </div>
                <h4 className="text-xs font-black text-neutral-800 uppercase tracking-tight">
                  AGREGAR PRODUCTO A LA ORDEN
                </h4>
              </div>
              
              {/* Botón azul para registrar producto nuevo */}
              <button
                type="button"
                onClick={() => setShowNuevoProductoModal(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-1.5 px-3.5 rounded-xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus size={14} />
                <span>Registrar Nuevo Producto (Completo)</span>
              </button>
            </div>
            
            {/* Buscador o Producto Seleccionado */}
            {!productoSeleccionado ? (
              <div className="space-y-1.5 relative">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-neutral-500 uppercase tracking-wider">BUSCAR PRENDA O CÓDIGO DE BARRAS</label>
                  <span className="text-[10px] font-bold text-neutral-500 flex items-center space-x-1">
                    <span>ESCÁNER DE BARRAS ACTIVO</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  </span>
                </div>
                <div className="relative flex items-center">
                  <Barcode size={18} className="absolute left-3 text-blue-600 pointer-events-none" />
                  <input
                    type="text"
                    value={busquedaProducto}
                    onChange={(e) => setBusquedaProducto(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleScanOrSearchCodigo(busquedaProducto);
                      }
                    }}
                    className="w-full pl-9 pr-10 py-2.5 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 focus:outline-none focus:border-blue-500 bg-white placeholder:text-neutral-400"
                    placeholder="Escribe el nombre de la prenda o escanee el código de barras..."
                  />
                  <ScanLine size={16} className="absolute right-3 text-neutral-400 pointer-events-none" />
                </div>
                <span className="text-[10px] text-neutral-400 font-medium block">
                  Puedes buscar por nombre de la prenda o escanear el código de barras para agregarlo rápidamente.
                </span>

                {/* Popover Productos filtrados — solo tipo stock */}
                {productosFiltrados.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-neutral-200 shadow-xl rounded-xl max-h-56 overflow-y-auto z-20 divide-y divide-neutral-100 font-sans">
                    {productosFiltrados.map((prod) => {
                      const variantesCount = prod.variantes?.length ?? 0;
                      return (
                        <div
                          key={prod.id}
                          onClick={() => seleccionarProductoCompra(prod)}
                          className="p-2.5 hover:bg-blue-50/50 text-xs font-semibold text-neutral-700 cursor-pointer flex items-center justify-between transition-colors"
                        >
                          <div className="space-y-0.5">
                            <span className="font-bold text-neutral-900 block">{prod.nombre}</span>
                            <div className="flex items-center space-x-2 text-[10px] text-neutral-400 font-medium">
                              <span>{variantesCount} variante{variantesCount !== 1 ? 's' : ''}</span>
                              {prod.precio_compra > 0 && (
                                <span className="text-neutral-600 font-bold font-mono">· Compra: Bs {Number(prod.precio_compra).toFixed(2)}</span>
                              )}
                              {(prod.precio_venta_base > 0 || prod.precio_venta > 0) && (
                                <span className="text-emerald-700 font-bold font-mono">· Venta: Bs {Number(prod.precio_venta_base || prod.precio_venta).toFixed(2)}</span>
                              )}
                            </div>
                          </div>
                          <span className="text-[9px] uppercase font-black text-blue-600 border border-blue-200 rounded-md px-1.5 py-0.5 shrink-0 bg-blue-50">
                            STOCK
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Si no lo encuentra, invitar a crearlo con el formulario oficial */}
                {busquedaProducto.trim().length >= 2 && productosFiltrados.length === 0 && !buscandoProductos && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProductForm(prev => ({ ...prev, nombre_p: busquedaProducto }));
                        setShowNuevoProductoModal(true);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline block cursor-pointer"
                    >
                      ¿No existe "{busquedaProducto}"? Crear con Formulario Completo de Inventario
                    </button>
                  </div>
                )}

                {buscandoProductos && (
                  <div className="absolute right-3 top-2.5 text-neutral-400">
                    <Loader2 size={14} className="animate-spin" />
                  </div>
                )}
              </div>
            ) : (
              /* Banner de Producto Seleccionado */
              <div className="flex items-center justify-between p-3 bg-blue-50/80 border border-blue-200 rounded-2xl shadow-2xs">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-2xs">
                    <Package size={20} />
                  </div>
                  <div>
                    <span className="text-xs font-black text-neutral-900 block">{productoSeleccionado.nombre}</span>
                    <span className="text-[10px] text-blue-700 font-bold">
                      {productoSeleccionado.variantes?.length ?? 0} variantes existentes · Control de Stock
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetCompraForm}
                  className="px-3 py-1.5 bg-white hover:bg-neutral-100 text-neutral-600 border border-neutral-200 text-xs font-bold rounded-xl cursor-pointer transition-all flex items-center gap-1 shadow-2xs"
                >
                  <X size={13} />
                  <span>Cambiar Prenda</span>
                </button>
              </div>
            )}

            {/* ── Matriz tallas × colores (solo cuando hay producto seleccionado) ── */}
            {productoSeleccionado && productoSeleccionado.tipo_manejo === 'stock' && (
              <div className="space-y-4 pt-1 border-t border-neutral-100">
                {/* Precios de Compra y Venta directamente en sus dos campos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg items-start">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-neutral-500 uppercase block h-4 leading-4 truncate">
                      Precio Unitario Compra (Bs) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={compraPrecioUnitario}
                      onChange={(e) => setCompraPrecioUnitario(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-[#E31E24] font-black text-right bg-white font-mono"
                      placeholder="Bs 0.00"
                    />
                    {(() => {
                      const origCompra = Number(
                        productoSeleccionado?.precio_compra ??
                        productoSeleccionado?.precio_compra_base ??
                        productoSeleccionado?.variantes?.find(v => v.precio_compra != null)?.precio_compra ??
                        0
                      );
                      const nuevoCompra = Number(compraPrecioUnitario || 0);
                      if (origCompra > 0 && nuevoCompra > 0 && Math.abs(nuevoCompra - origCompra) > 0.001) {
                        return (
                          <div className="text-[10px] text-amber-800 bg-amber-50 p-1.5 rounded-lg border border-amber-200 flex items-start gap-1">
                            <AlertCircle size={12} className="shrink-0 text-amber-600 mt-0.5" />
                            <span>Actualizará el precio de compra actual (anterior: Bs {origCompra.toFixed(2)}).</span>
                          </div>
                        );
                      }
                      if (origCompra > 0) {
                        return (
                          <span className="text-[10px] text-neutral-400 font-semibold block">
                            Precio compra actual: Bs {origCompra.toFixed(2)}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-emerald-700 uppercase block h-4 leading-4 truncate">
                      Precio Venta Público (Bs)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={compraPrecioVenta}
                      onChange={(e) => setCompraPrecioVenta(e.target.value)}
                      className="w-full px-3 py-2 border border-emerald-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-black text-right bg-emerald-50/20 font-mono text-emerald-800"
                      placeholder="Bs 0.00"
                    />
                    {/* MED-3: Advertencia si cambia el precio de venta actual del producto */}
                    {(() => {
                      const origVenta = Number(productoSeleccionado?.precio_venta_base ?? productoSeleccionado?.precio_venta ?? 0);
                      const nuevoVenta = Number(compraPrecioVenta || 0);
                      const compraNum = Number(compraPrecioUnitario || 0);
                      
                      if (origVenta > 0 && nuevoVenta > 0 && Math.abs(nuevoVenta - origVenta) > 0.001) {
                        return (
                          <div className="text-[10px] text-amber-800 bg-amber-50 p-1.5 rounded-lg border border-amber-200 flex items-start gap-1">
                            <AlertCircle size={12} className="shrink-0 text-amber-600 mt-0.5" />
                            <span>Actualizará el precio de venta de todas las variantes (actual: Bs {origVenta.toFixed(2)}).</span>
                          </div>
                        );
                      }
                      if (compraNum > 0 && nuevoVenta > 0 && nuevoVenta <= compraNum) {
                        return (
                          <div className="text-[10px] text-rose-800 bg-rose-50 p-1.5 rounded-lg border border-rose-200 flex items-start gap-1">
                            <AlertCircle size={12} className="shrink-0 text-rose-600 mt-0.5" />
                            <span>El precio de venta es menor o igual al de compra (margen nulo o negativo).</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>

                {/* 1. Catálogo de Colores para el Producto */}
                {colores.length > 0 && (
                  <div className="space-y-2.5 bg-neutral-50/70 p-3.5 rounded-2xl border border-neutral-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="text-[10px] font-black text-neutral-600 uppercase tracking-wider block">
                          1. Seleccionar Colores de la Prenda ({colores.length})
                        </label>
                        <p className="text-[10px] text-neutral-400 font-semibold">
                          Selecciona los colores para abrir sus tarjetas de tallas y stock
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={busquedaColorCompra}
                          onChange={(e) => setBusquedaColorCompra(e.target.value)}
                          placeholder="🔍 Buscar color..."
                          className="px-2.5 py-1 text-xs border border-neutral-200 rounded-xl focus:outline-none focus:border-[#E31E24] bg-white w-36 font-semibold shadow-2xs"
                        />
                        {compraSelectedColores.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCompraSelectedColores([]);
                              setCompraColorTallasMap({});
                            }}
                            className="text-[10px] font-bold text-[#E31E24] hover:underline cursor-pointer shrink-0"
                          >
                            Limpiar ({compraSelectedColores.length})
                          </button>
                        )}
                        <button 
                          type="button" 
                          onClick={() => setShowNuevoColorModal(true)}
                          className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer shrink-0"
                        >
                          + Nuevo Color
                        </button>
                      </div>
                    </div>

                    {/* Tabs de Familias de Color */}
                    <div className="flex flex-wrap gap-1">
                      {['Todos', 'Neutros / Básicos', 'Rojos y Rosados', 'Azules y Celestes', 'Verdes', 'Amarillos y Naranjas', 'Lilas y Morados', 'Metálicos y Especiales'].map(fam => (
                        <button
                          key={fam}
                          type="button"
                          onClick={() => setSelectedColorFamilyCompra(fam)}
                          className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                            selectedColorFamilyCompra === fam
                              ? 'bg-neutral-900 text-white shadow-2xs'
                              : 'bg-white text-neutral-500 border border-neutral-200 hover:bg-neutral-100'
                          }`}
                        >
                          {fam}
                        </button>
                      ))}
                    </div>

                    <div className="p-2.5 bg-white border border-neutral-200/80 rounded-xl flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                      {coloresFiltradosCompra.length === 0 ? (
                        <span className="text-xs text-neutral-400 font-medium py-1">No se encontraron colores con "{busquedaColorCompra}"</span>
                      ) : (
                        coloresFiltradosCompra.map(c => {
                          const sel = compraSelectedColores.includes(c.nombre);
                          return (
                            <button
                              key={c.id_color ?? c.id ?? c.nombre}
                              type="button"
                              onClick={() => toggleCompraColor(c.nombre)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                sel
                                  ? 'bg-[#E31E24] border-[#E31E24] text-white shadow-sm shadow-[#E31E24]/20'
                                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100 hover:border-neutral-300'
                              }`}
                            >
                              {c.codigo_hex && (
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0 shadow-2xs"
                                  style={{ backgroundColor: c.codigo_hex }}
                                />
                              )}
                              <span>{c.nombre}</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* 2. Tarjetas por Color con sus Tallas y Cantidades (Estructura Inventario) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black text-neutral-600 uppercase tracking-wider block">
                      2. Tallas y Cantidades a Ingresar por Color
                    </label>
                    <span className="text-[10px] text-neutral-400 font-semibold">
                      {compraSelectedColores.length} color{compraSelectedColores.length !== 1 ? 'es' : ''} activo{compraSelectedColores.length !== 1 ? 's' : ''}
                    </span>
                  </div>

                  {compraSelectedColores.length === 0 ? (
                    <div className="p-4 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                      <p className="text-xs font-bold text-neutral-500">
                        Selecciona uno o más colores arriba para definir sus tallas y cantidades.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {compraSelectedColores.map((colorName) => {
                        const colorObj = colores.find(c => c.nombre === colorName);
                        const colorHex = colorObj?.codigo_hex || '#444';
                        const assignedTallas = compraColorTallasMap[colorName] || [];
                        const currentSizeType = getActiveSizeTypeForColorCompra(colorName);
                        const colorSubtotal = getColorSubtotalCompra(colorName);

                        return (
                          <div 
                            key={colorName}
                            className="bg-white border border-neutral-200/90 rounded-2xl p-3.5 space-y-3 shadow-xs hover:border-neutral-300 transition-all"
                          >
                            {/* Header de la Tarjeta del Color */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                              <div className="flex items-center space-x-2.5">
                                <span 
                                  className="w-5 h-5 rounded-full border border-black/15 shadow-sm shrink-0" 
                                  style={{ backgroundColor: colorHex }} 
                                />
                                <div>
                                  <h4 className="text-xs font-black text-neutral-900 uppercase tracking-wider">
                                    Color: {colorName}
                                  </h4>
                                  <p className="text-[9px] font-semibold text-neutral-400">
                                    {assignedTallas.length} {assignedTallas.length === 1 ? 'talla asignada' : 'tallas asignadas'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center space-x-2">
                                <span className="text-[11px] font-black text-neutral-700 bg-neutral-100 px-2.5 py-0.5 rounded-xl border border-neutral-200/70 font-mono">
                                  Subtotal: {colorSubtotal} u.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleCompraColor(colorName)}
                                  className="text-neutral-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                                  title="Quitar este color"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            {/* Selector de Tallas para este color */}
                            {Object.keys(groupedSizes).length > 0 && (
                              <div className="space-y-2 bg-neutral-50/70 p-2.5 rounded-xl border border-neutral-100">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-[9px] font-black text-neutral-500 uppercase tracking-wider">
                                    Tallas para {colorName}:
                                  </span>

                                  {/* Pestañas de categorías de tallas */}
                                  <div className="flex flex-wrap gap-1">
                                    {Object.keys(groupedSizes).map(type => (
                                      <button
                                        key={type}
                                        type="button"
                                        onClick={() => setActiveSizeTypeForColorCompra(colorName, type)}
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
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {groupedSizes[currentSizeType].map(sizeObj => {
                                      const val = sizeObj.valor;
                                      const isAssigned = assignedTallas.includes(val);
                                      return (
                                        <button
                                          key={sizeObj.id_talla ?? sizeObj.id ?? val}
                                          type="button"
                                          onClick={() => toggleTallaForColorCompra(colorName, val)}
                                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1 border ${
                                            isAssigned
                                              ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-xs shadow-[#E31E24]/20'
                                              : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100 hover:border-neutral-300'
                                          }`}
                                        >
                                          <span>{val}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Tallas Asignadas con Controles de Cantidad */}
                            <div className="space-y-2">
                              {assignedTallas.length === 0 ? (
                                <div className="flex items-center justify-between p-2.5 bg-neutral-50 rounded-xl border border-neutral-200">
                                  <span className="text-xs font-bold text-neutral-700">Talla Única / Estándar</span>
                                  <div className="flex items-center space-x-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleDecrementStockCompra(`Única_${colorName}`)}
                                      className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer"
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      min="1"
                                      value={compraCantidades[`Única_${colorName}`] ?? '1'}
                                      onChange={(e) => handleStockChangeCompra(`Única_${colorName}`, e.target.value)}
                                      className="w-11 text-center py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-black text-[#E31E24] focus:outline-none focus:border-[#E31E24]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleIncrementStockCompra(`Única_${colorName}`)}
                                      className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer"
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                                  {assignedTallas.map(tallaVal => {
                                    const comboKey = `${tallaVal}_${colorName}`;
                                    const stockVal = compraCantidades[comboKey] ?? '1';

                                    // Chequear si la variante ya existe
                                    const varExistente = (productoSeleccionado.variantes ?? []).find(v => {
                                      const vTalla = v.talla_relacion?.valor ?? v.talla?.valor ?? v.talla ?? null;
                                      const vColor = v.color_relacion?.nombre ?? v.color?.nombre ?? v.color ?? null;
                                      return (vTalla === tallaVal) && (vColor === colorName);
                                    });

                                    return (
                                      <div
                                        key={comboKey}
                                        className={`p-2 rounded-xl border flex items-center justify-between space-x-2 transition-all ${
                                          varExistente ? 'border-emerald-200 bg-emerald-50/40' : 'border-blue-200 bg-blue-50/40'
                                        }`}
                                      >
                                        <div className="flex items-center space-x-1.5 min-w-0">
                                          <button
                                            type="button"
                                            onClick={() => toggleTallaForColorCompra(colorName, tallaVal)}
                                            className="text-neutral-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
                                            title="Quitar esta talla"
                                          >
                                            <X size={12} />
                                          </button>
                                          <div className="truncate">
                                            <span className="text-xs font-black text-neutral-800 block truncate">
                                              Talla {tallaVal}
                                            </span>
                                            <span className={`text-[8px] font-bold block ${
                                              varExistente ? 'text-emerald-700' : 'text-blue-700'
                                            }`}>
                                              {varExistente ? `Stock act: ${varExistente.stock_actual ?? 0}` : 'Nueva variante'}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center space-x-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => handleDecrementStockCompra(comboKey)}
                                            className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer shadow-2xs"
                                          >
                                            -
                                          </button>
                                          <input
                                            type="number"
                                            min="1"
                                            value={stockVal}
                                            onChange={(e) => handleStockChangeCompra(comboKey, e.target.value)}
                                            className="w-10 text-center py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-black text-[#E31E24] focus:outline-none focus:border-[#E31E24] shadow-2xs"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleIncrementStockCompra(comboKey)}
                                            className="w-6 h-6 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-600 flex items-center justify-center text-xs font-black transition-all cursor-pointer shadow-2xs"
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

                {/* Resumen y Subtotal en tiempo real de la prenda actual */}
                {getCombosActivos().length > 0 && (
                  <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-2xl flex items-center justify-between shadow-2xs">
                    <div>
                      <span className="text-[10px] font-black text-blue-800 uppercase tracking-wider block">Resumen de esta Prenda</span>
                      <span className="text-xs font-bold text-neutral-800">
                        {getCombosActivos().reduce((acc, combo) => acc + max1(compraCantidades[combo.key]), 0)} prenda(s) a ingresar
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-black text-blue-800 uppercase tracking-wider block">Subtotal a Agregar</span>
                      <strong className="text-base font-black text-[#E31E24] font-mono">
                        {fmt(getCombosActivos().reduce((acc, combo) => acc + max1(compraCantidades[combo.key]), 0) * (Number(compraPrecioUnitario) || 0))}
                      </strong>
                    </div>
                  </div>
                )}

                {/* Botón para agregar líneas a la compra */}
                <div className="pt-3 flex items-center justify-between border-t border-neutral-100">
                  <p className="text-[10px] text-neutral-500 font-bold">
                    {getCombosActivos().length > 0
                      ? `${getCombosActivos().length} combinación(es) lista(s) para añadir`
                      : 'Selecciona colores y tallas para agregar stock'}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      type="button"
                      onClick={resetCompraForm}
                    >
                      Cancelar
                    </Button>
                    <Button
                      variant="primary"
                      type="button"
                      onClick={agregarLineaDraft}
                      disabled={getCombosActivos().length === 0}
                    >
                      <Plus size={14} className="mr-1" />
                      <span>Añadir a la Orden</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 3: Lista Borrador de Ítems Agregados */}
          <div className="border border-neutral-200/80 rounded-2xl p-4 space-y-3 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-6 h-6 rounded-lg bg-neutral-100 text-neutral-700 flex items-center justify-center">
                  <FileText size={14} />
                </div>
                <h4 className="text-xs font-black text-neutral-800 uppercase tracking-tight">
                  ÍTEMS INCLUIDOS EN ESTA ORDEN ({detallesDraft.length})
                </h4>
              </div>
              <div className="flex items-center space-x-6">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-neutral-500">
                  <span className="text-[10px] uppercase font-black tracking-wider text-neutral-400">TOTAL ÍTEMS</span>
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full font-extrabold text-[11px]">
                    {detallesDraft.reduce((acc, d) => acc + (d.tipo_manejo === 'stock' ? d.cantidad : (d.piezas?.length ?? 1)), 0)}
                  </span>
                </div>
                <div className="text-xs font-black">
                  <span className="text-[10px] uppercase font-black tracking-wider text-neutral-400 mr-1.5">TOTAL</span>
                  <span className="text-[#E31E24] font-mono text-sm">{fmt(totalGeneralDraft)}</span>
                </div>
              </div>
            </div>

            {detallesDraft.length === 0 ? (
              <div className="overflow-x-auto border border-neutral-100 rounded-xl">
                <table className="w-full text-left border-collapse text-xs font-sans">
                  <thead>
                    <tr className="bg-neutral-50/80 border-b border-neutral-200/80 text-neutral-400 font-black uppercase text-[9px] tracking-wider">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">PRODUCTO</th>
                      <th className="py-2.5 px-3">CATEGORÍA</th>
                      <th className="py-2.5 px-3">TALLA</th>
                      <th className="py-2.5 px-3 text-center">CANTIDAD</th>
                      <th className="py-2.5 px-3 text-right">PRECIO UNIT.</th>
                      <th className="py-2.5 px-3 text-right">SUBTOTAL</th>
                      <th className="py-2.5 px-3 text-center">ACCIÓN</th>
                    </tr>
                  </thead>
                </table>
                <div className="py-12 px-4 text-center bg-white flex flex-col items-center justify-center space-y-2">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-400 flex items-center justify-center shadow-2xs">
                    <PackageOpen size={28} />
                  </div>
                  <div className="space-y-0.5 max-w-sm">
                    <h5 className="text-xs font-black text-neutral-800">Aún no has agregado ítems a esta compra.</h5>
                    <p className="text-[11px] text-neutral-400 font-medium">Utilice el buscador o el selector de producto superior para comenzar.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs font-sans">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-black uppercase text-[9px] tracking-wider">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">PRODUCTO</th>
                      <th className="py-2.5 px-3">CATEGORÍA</th>
                      <th className="py-2.5 px-3">TALLA / COLOR</th>
                      <th className="py-2.5 px-3 text-center">CANTIDAD</th>
                      <th className="py-2.5 px-3 text-right">PRECIO UNIT.</th>
                      <th className="py-2.5 px-3 text-right">SUBTOTAL</th>
                      <th className="py-2.5 px-3 text-center">ACCIÓN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detallesDraft.map((d, index) => (
                      <tr key={index} className="border-b border-neutral-100 hover:bg-neutral-50/50 font-semibold">
                        <td className="py-3 px-3 text-neutral-400 font-mono text-[11px]">{index + 1}</td>
                        <td className="py-3 px-3 text-neutral-800 font-bold">{d.producto_nombre}</td>
                        <td className="py-3 px-3 text-neutral-500 text-[11px]">
                          <Badge className={d.tipo_manejo === 'stock' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}>
                            {d.tipo_manejo === 'stock' ? 'STOCK' : 'P. ÚNICA'}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-neutral-600 font-medium text-[11px]">
                          {d.tipo_manejo === 'stock' ? (
                            <span>{d.variante_label}</span>
                          ) : (
                            <span>{d.piezas.length} piezas físicas</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center text-neutral-800 font-bold">
                          {d.tipo_manejo === 'stock' ? d.cantidad : d.piezas.length}
                        </td>
                        <td className="py-3 px-3 text-right text-neutral-600 font-mono">{fmt(d.precio_compra_unitario)}</td>
                        <td className="py-3 px-3 text-right text-neutral-900 font-black font-mono">{fmt(d.subtotal)}</td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => removerLineaDraft(index)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Quitar ítem"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* ── MODAL 3: PRODUCTO FORM MODAL OFICIAL TAL CUAL COMO EN INVENTARIO ── */}
      <ProductoFormModal
        isOpen={showNuevoProductoModal}
        onClose={() => setShowNuevoProductoModal(false)}
        onSubmit={handleSaveProductFromCompras}
        productForm={productForm}
        setProductForm={setProductForm}
        subcategories={subcategories}
        brands={brands}
        handleOpenCreateBrandModal={(name, callback) => {
          setBrandForm({ nombre: name || '', descripcion: '' });
          setBrandSelectCallback(() => callback);
          setShowBrandModal(true);
        }}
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
        getActiveCombinations={getActiveCombinations}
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

      {/* ── MODAL 4: CREACIÓN DE MARCAS ── */}
      <BrandCreateModal
        isOpen={showBrandModal}
        onClose={() => setShowBrandModal(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!brandForm.nombre.trim()) return;
          setSavingBrand(true);
          try {
            const res = await api.inventario.marcas.crear(brandForm);
            const newBrand = res.data?.data || res.data;
            if (newBrand && newBrand.id) {
              setBrands(prev => [...prev, newBrand]);
              if (brandSelectCallback) brandSelectCallback(newBrand.id);
              showToast(`Marca "${newBrand.nombre}" creada y seleccionada.`, 'success');
              setShowBrandModal(false);
            }
          } catch (err) {
            showToast('Error al crear la marca', 'error');
          } finally {
            setSavingBrand(false);
          }
        }}
        brandForm={brandForm}
        setBrandForm={setBrandForm}
        saving={savingBrand}
        error={brandError}
      />

      {/* ── MODAL 5: CREAR NUEVA TALLA ── */}
      <Modal
        isOpen={showNuevaTallaModal}
        onClose={() => setShowNuevaTallaModal(false)}
        size="sm"
        header={
          <div className="p-3.5 border-b border-neutral-100 flex items-center justify-between bg-purple-50/50 rounded-t-3xl">
            <div className="flex items-center space-x-2">
              <Tag size={16} className="text-purple-700" />
              <h3 className="text-xs font-black text-neutral-800 uppercase">Crear Nueva Talla</h3>
            </div>
            <button onClick={() => setShowNuevaTallaModal(false)} className="text-neutral-400 hover:text-neutral-600">
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex justify-end space-x-2">
            <Button variant="outline" onClick={() => setShowNuevaTallaModal(false)}>
              Cancelar
            </Button>
            <Button
              onClick={guardarNuevaTalla}
              disabled={guardandoNuevaTalla}
              className="bg-purple-700 hover:bg-purple-800 text-white font-bold"
            >
              {guardandoNuevaTalla ? 'Guardando...' : 'Guardar Talla'}
            </Button>
          </div>
        }
      >
        <div className="space-y-2 font-sans text-xs">
          <label className="text-[10px] font-black text-neutral-500 uppercase block">Nombre / Valor de Talla *</label>
          <input
            type="text"
            value={nuevaTallaValor}
            onChange={(e) => setNuevaTallaValor(e.target.value)}
            placeholder="Ej. XXL, 38, S/M, Única..."
            className="w-full px-3 py-2 border border-neutral-200 rounded-xl font-bold"
          />
        </div>
      </Modal>

      {/* ── MODAL 6: CREAR NUEVO COLOR ── */}
      <Modal
        isOpen={showNuevoColorModal}
        onClose={() => setShowNuevoColorModal(false)}
        size="sm"
        header={
          <div className="p-3.5 border-b border-neutral-100 flex items-center justify-between bg-purple-50/50 rounded-t-3xl">
            <div className="flex items-center space-x-2">
              <Palette size={16} className="text-purple-700" />
              <h3 className="text-xs font-black text-neutral-800 uppercase">Crear Nuevo Color</h3>
            </div>
            <button onClick={() => setShowNuevoColorModal(false)} className="text-neutral-400 hover:text-neutral-600">
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex justify-end space-x-2">
            <Button variant="outline" onClick={() => setShowNuevoColorModal(false)}>
              Cancelar
            </Button>
            <Button
              onClick={guardarNuevoColor}
              disabled={guardandoNuevoColor}
              className="bg-purple-700 hover:bg-purple-800 text-white font-bold"
            >
              {guardandoNuevoColor ? 'Guardando...' : 'Guardar Color'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 font-sans text-xs">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-neutral-500 uppercase block">Nombre del Color *</label>
            <input
              type="text"
              value={nuevoColorNombre}
              onChange={(e) => setNuevoColorNombre(e.target.value)}
              placeholder="Ej. Palo Rosa, Azul Noche, Champagne..."
              className="w-full px-3 py-2 border border-neutral-200 rounded-xl font-bold"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-neutral-500 uppercase block">Muestra de Color (HEX)</label>
            <div className="flex items-center space-x-2">
              <input
                type="color"
                value={nuevoColorHex}
                onChange={(e) => setNuevoColorHex(e.target.value)}
                className="w-9 h-9 p-0.5 border border-neutral-200 rounded-lg cursor-pointer"
              />
              <input
                type="text"
                value={nuevoColorHex}
                onChange={(e) => setNuevoColorHex(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-200 rounded-xl font-mono text-xs font-bold"
              />
            </div>
          </div>
        </div>
      </Modal>



      {/* ── MODAL ANULAR COMPRA (SOLO ADMIN) ── */}
      <Modal
        isOpen={showAnularModal}
        onClose={() => { if (!procesandoAnular) { setShowAnularModal(false); setCompraAAnular(null); } }}
        header={
          <div className="flex items-center justify-between w-full border-b border-neutral-100 pb-3">
            <div className="flex items-center space-x-2 text-rose-600">
              <AlertTriangle size={18} />
              <h3 className="text-sm font-black text-neutral-800 tracking-tight uppercase">
                Anular y Revertir Compra #CMP-{compraAAnular?.id_compra ?? compraAAnular?.id}
              </h3>
            </div>
            <button
              onClick={() => { if (!procesandoAnular) { setShowAnularModal(false); setCompraAAnular(null); } }}
              className="w-8 h-8 rounded-lg hover:bg-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex items-center justify-end space-x-2">
            <Button
              type="button"
              variant="outline"
              disabled={procesandoAnular}
              onClick={() => { setShowAnularModal(false); setCompraAAnular(null); }}
              className="text-xs py-2 px-3 cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={procesandoAnular || !motivoAnulacion.trim()}
              onClick={handleConfirmarAnular}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 cursor-pointer shadow-md shadow-rose-600/20"
            >
              {procesandoAnular ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              <span>{procesandoAnular ? 'Anulando...' : 'Confirmar Anulación'}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs font-sans">
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] leading-relaxed">
            <p className="font-bold">⚠️ Consecuencias de anular esta compra:</p>
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li>El stock adquirido se restará automáticamente del inventario (siempre que no haya sido vendido).</li>
              <li>Si fue pagada con dinero de caja chica, el egreso dejará de restarse de la caja activa.</li>
              <li>El registro permanecerá en el sistema marcado como <strong>Anulada</strong> para fines de auditoría.</li>
            </ul>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Motivo de Anulación <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={motivoAnulacion}
              onChange={(e) => setMotivoAnulacion(e.target.value)}
              placeholder="Explique el motivo por el cual se anula esta compra (error en carga, proveedor canceló pedido, etc.)..."
              className="w-full p-2.5 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-rose-500 font-semibold"
            />
          </div>
        </div>
      </Modal>

      {/* ── MODAL EDITAR COMPRA (SOLO ADMIN) ── */}
      <Modal
        isOpen={showEditModal}
        onClose={() => { if (!procesandoEditar) { setShowEditModal(false); setCompraAEditar(null); } }}
        size="2xl"
        header={
          <div className="flex items-center justify-between w-full border-b border-neutral-100 pb-3">
            <div className="flex items-center space-x-2 text-amber-600">
              <Pencil size={18} />
              <h3 className="text-sm font-black text-neutral-800 tracking-tight uppercase">
                Editar Compra #CMP-{compraAEditar?.id_compra ?? compraAEditar?.id}
              </h3>
            </div>
            <button
              onClick={() => { if (!procesandoEditar) { setShowEditModal(false); setCompraAEditar(null); } }}
              className="w-8 h-8 rounded-lg hover:bg-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        }
        footer={
          <div className="flex items-center justify-end space-x-2">
            <Button
              type="button"
              variant="outline"
              disabled={procesandoEditar}
              onClick={() => { setShowEditModal(false); setCompraAEditar(null); }}
              className="text-xs py-2 px-3 cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={procesandoEditar || cargandoDetalleEdicion}
              onClick={handleGuardarEdicion}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 cursor-pointer shadow-md shadow-amber-600/20"
            >
              {procesandoEditar ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{procesandoEditar ? 'Guardando...' : 'Guardar Cambios'}</span>
            </Button>
          </div>
        }
      >
        {cargandoDetalleEdicion ? (
          <div className="flex flex-col items-center justify-center py-16 text-neutral-400">
            <Loader2 size={24} className="animate-spin mb-2" />
            <span className="text-xs font-semibold">Cargando datos para edición...</span>
          </div>
        ) : (
          <form onSubmit={handleGuardarEdicion} className="space-y-4 text-xs font-sans">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                  Fecha y Hora de Compra
                </label>
                <input
                  type="datetime-local"
                  value={editFormData.fecha_compra}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, fecha_compra: e.target.value }))}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-amber-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                  Método de Pago
                </label>
                <select
                  value={editFormData.metodo_pago}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, metodo_pago: e.target.value }))}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-amber-500 font-semibold cursor-pointer"
                >
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Tarjeta">Tarjeta</option>
                  <option value="Crédito Proveedor">Crédito Proveedor</option>
                  <option value="Crédito">Crédito</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                  Fuente de Fondos
                </label>
                <select
                  value={editFormData.fuente_fondos}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, fuente_fondos: e.target.value }))}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-amber-500 font-semibold cursor-pointer"
                >
                  <option value="caja">Cajas Cerradas (Dinero de Cierres)</option>
                  <option value="capital_propio">Capital Propio / Dueña</option>
                  <option value="credito_proveedor">Crédito Proveedor</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                  Notas / Observaciones
                </label>
                <input
                  type="text"
                  value={editFormData.notas}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, notas: e.target.value }))}
                  placeholder="Observaciones de la compra..."
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs focus:outline-none focus:border-amber-500 font-semibold"
                />
              </div>
            </div>

            {/* Líneas de compra editables */}
            {editFormData.detalles.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-neutral-100">
                <h4 className="font-extrabold text-neutral-800 text-xs">Líneas de Compra (Ajuste de Cantidades y Precios)</h4>
                <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase text-[9px]">
                        <th className="py-2 px-3">Producto</th>
                        <th className="py-2 px-3">Variante / Pieza</th>
                        <th className="py-2 px-3 text-center">Cantidad</th>
                        <th className="py-2 px-3 text-right">Precio Compra Unit.</th>
                        <th className="py-2 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editFormData.detalles.map((det, idx) => {
                        const cantNum = det.cantidad === '' ? 0 : (parseInt(det.cantidad, 10) || 0);
                        const precioNum = det.precio_compra_unitario === '' ? 0 : (parseFloat(det.precio_compra_unitario) || 0);
                        const subtotalCalc = roundTo2(cantNum * precioNum);
                        return (
                          <tr key={det.id_detalle_compra || idx} className="border-b border-neutral-100">
                            <td className="py-2.5 px-3 font-bold text-neutral-800">{det.producto_nombre}</td>
                            <td className="py-2.5 px-3 text-neutral-500 font-mono text-[10px]">
                              {det.variante_talla ? `Talla: ${det.variante_talla} | Color: ${det.variante_color}` : (det.pieza_codigo_barra ? `Pieza: ${det.pieza_codigo_barra}` : 'Única')}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {det.tipo_manejo === 'stock' ? (
                                <input
                                  type="number"
                                  min="1"
                                  value={det.cantidad ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setEditFormData(prev => {
                                      const nextDet = [...prev.detalles];
                                      nextDet[idx] = { 
                                        ...nextDet[idx], 
                                        cantidad: raw === '' ? '' : (parseInt(raw, 10) < 0 ? 0 : raw)
                                      };
                                      return { ...prev, detalles: nextDet };
                                    });
                                  }}
                                  onBlur={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    const finalVal = isNaN(parsed) || parsed < 1 ? 1 : parsed;
                                    setEditFormData(prev => {
                                      const nextDet = [...prev.detalles];
                                      nextDet[idx] = { ...nextDet[idx], cantidad: finalVal };
                                      return { ...prev, detalles: nextDet };
                                    });
                                  }}
                                  className="w-16 px-2 py-1 text-center border border-neutral-200 rounded-lg text-xs font-bold focus:outline-none focus:border-amber-500"
                                />
                              ) : (
                                <span className="font-bold text-neutral-700">1</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={det.precio_compra_unitario ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setEditFormData(prev => {
                                    const nextDet = [...prev.detalles];
                                    nextDet[idx] = { ...nextDet[idx], precio_compra_unitario: raw };
                                    return { ...prev, detalles: nextDet };
                                  });
                                }}
                                onBlur={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  const finalVal = isNaN(parsed) || parsed < 0 ? 0 : parsed;
                                  setEditFormData(prev => {
                                    const nextDet = [...prev.detalles];
                                    nextDet[idx] = { ...nextDet[idx], precio_compra_unitario: finalVal };
                                    return { ...prev, detalles: nextDet };
                                  });
                                }}
                                className="w-24 px-2 py-1 text-right border border-neutral-200 rounded-lg text-xs font-bold focus:outline-none focus:border-amber-500"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right font-black font-mono text-neutral-800">
                              {fmt(subtotalCalc)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </form>
        )}
      </Modal>

      {/* ── MODAL ETIQUETAS DESDE VER COMPRA ── */}
      <ImprimirEtiquetasModal
        isOpen={showEtiquetasCompraModal}
        onClose={() => { setShowEtiquetasCompraModal(false); setEtiquetasCompraProductoVirtual(null); }}
        producto={etiquetasCompraProductoVirtual}
        title={etiquetasCompraProductoVirtual ? `Etiquetas — ${etiquetasCompraProductoVirtual.nombre}` : 'Imprimir Etiquetas'}
      />

    </div>
  );
};

export default ComprasPage;
