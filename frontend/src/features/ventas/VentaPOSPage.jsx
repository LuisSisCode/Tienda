import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  ShoppingCart, Barcode, Plus, Minus, Trash2,
  CreditCard, Banknote, Smartphone, ChevronRight, ChevronDown, AlertCircle,
  Package, Tag, CheckCircle2, RefreshCw, Zap, Lock,
  Store, Clock, Loader2, KeyRound,
} from 'lucide-react';
import Button from '../../shared/ui/Button';
import Badge from '../../shared/ui/Badge';
import DressPlaceholder from '../../shared/components/ui/DressPlaceholder';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { useToast } from '../../context/ToastContext';
import BarcodeScannerInput from '../inventario/_components/BarcodeScannerInput';
import inventarioService from '../../services/modules/inventario.service';
import ventasService from '../../services/modules/ventas.service';
import finanzasService from '../../services/modules/finanzas.service';
import http from '../../services/http/client';
import TicketModal from './_components/TicketModal';
import AperturaCajaModal from './_components/AperturaCajaModal';


// ─── Modern Shopping Cart Grid Icon (Wireframe Basket Style) ─────────────────
const ModernCartIcon = ({ size = 22, className = '', color = 'currentColor' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    {/* Handle / Main Basket Frame */}
    <path
      d="M2.5 5H6.8L9.8 19C10 19.8 10.7 20.4 11.6 20.4H26.2C27 20.4 27.7 19.8 28 19L30.2 8.5H7.5"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Grid Horizontal wire */}
    <path
      d="M8.7 13.8H29"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Grid Vertical wires */}
    <path
      d="M13.5 8.5L14.2 19"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M19 8.5V19"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M24.5 8.5L23.8 19"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Lower Chassis Bar */}
    <path
      d="M9.5 23H26.5"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Left Wheel */}
    <circle
      cx="12"
      cy="27"
      r="2.2"
      stroke={color}
      strokeWidth="2.4"
      fill="none"
    />
    {/* Right Wheel */}
    <circle
      cx="24"
      cy="27"
      r="2.2"
      stroke={color}
      strokeWidth="2.4"
      fill="none"
    />
  </svg>
);

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n) => `Bs ${Number(n ?? 0).toFixed(2)}`;
const buildCartKey = (tipo, id) => `${tipo}-${id}`;

const formatImgUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
  const cleanBase = baseUrl.replace(/\/api\/?$/, '');
  return `${cleanBase}/${url.replace(/^\//, '')}`;
};

const fmtHora = (isoStr) => {
  if (!isoStr) return '—';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'pm' : 'am';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const formattedHours = String(hours).padStart(2, '0');
    return `${formattedHours}:${minutes} ${ampm}`;
  } catch { return '—'; }
};

const getTalla = (obj) => {
  if (!obj) return null;
  if (typeof obj.talla === 'object') return obj.talla?.valor || obj.talla?.nombre || null;
  return obj.talla || obj.talla_relacion?.valor || null;
};

const getColor = (obj) => {
  if (!obj) return null;
  if (typeof obj.color === 'object') return obj.color?.nombre || obj.color?.valor || null;
  return obj.color_nombre || obj.color || obj.color_relacion?.nombre || null;
};

const getColorHex = (obj) => {
  if (!obj) return null;
  if (typeof obj.color === 'object') return obj.color?.hex || null;
  return obj.color_hex || obj.color_relacion?.hex || null;
};

const matchesBarcode = (itemBarcode, searchCode) => {
  if (!itemBarcode || !searchCode) return false;
  const b1 = String(itemBarcode).trim().toLowerCase();
  const b2 = String(searchCode).trim().toLowerCase();
  if (b1 === b2) return true;
  const num1 = b1.replace(/\D/g, '').replace(/^0+/, '');
  const num2 = b2.replace(/\D/g, '').replace(/^0+/, '');
  return Boolean(num1 && num2 && num1 === num2);
};

const extractItems = (producto) => {
  const results = [];
  if (!producto || producto.activo === false || producto.activo === 0 || producto.activo === '0') {
    return results;
  }
  const fotoUrl = producto.foto || producto.foto_principal || producto.fotos?.find(f => f.es_principal)?.url || producto.fotos?.[0]?.url || null;

  if (producto.variantes?.length) {
    producto.variantes.forEach((v) => {
      const stock = parseInt(v.stock_actual ?? v.stock ?? 0, 10);
      const isActivo = v.activo !== false && v.activo !== 0 && v.activo !== '0';
      if (isActivo && stock > 0) {
        const tallaStr = getTalla(v);
        const colorStr = getColor(v);
        const colorHex = getColorHex(v);
        results.push({
          tipo: 'variante',
          id: v.id_variante ?? v.id,
          nombre: producto.nombre || producto.nombre_p,
          detalle: [tallaStr, colorStr].filter(Boolean).join(' / ') || 'Variante',
          talla: tallaStr,
          color: colorStr,
          color_hex: colorHex,
          precio: parseFloat(v.precio_venta ?? producto.precio_venta_base ?? 0),
          stock_disponible: stock,
          codigo_barra: v.codigo_barra ?? v.codigo ?? '',
          id_variante: v.id_variante ?? v.id,
          id_pieza: null,
          foto: v.imagen_url || v.foto || fotoUrl,
        });
      }
    });
  }
  if (producto.piezas_unicas?.length) {
    producto.piezas_unicas.forEach((p) => {
      const estadoStr = String(p.estado || '').toLowerCase();
      if (estadoStr === 'disponible') {
        const tallaStr = getTalla(p);
        const colorStr = getColor(p);
        const colorHex = getColorHex(p);
        results.push({
          tipo: 'pieza',
          id: p.id_pieza ?? p.id,
          nombre: producto.nombre || producto.nombre_p,
          detalle: [tallaStr, colorStr].filter(Boolean).join(' / ') || 'P. Única',
          talla: tallaStr,
          color: colorStr,
          color_hex: colorHex,
          precio: parseFloat(p.precio_venta ?? producto.precio_venta_base ?? 0),
          stock_disponible: 1,
          codigo_barra: p.codigo_barra ?? p.codigo ?? '',
          id_variante: null,
          id_pieza: p.id_pieza ?? p.id,
          foto: p.imagen_url || p.foto || fotoUrl,
        });
      }
    });
  }
  return results;
};

/**
 * Extrae TODAS las variantes y piezas de un producto para mostrarlas en la tarjeta
 * de resultados del POS (incluyendo las agotadas con su estado correspondiente).
 */
const extractAllItemsForCard = (producto) => {
  const results = [];
  if (!producto) return results;
  const prodInactivo = producto.activo === false || producto.activo === 0 || producto.activo === '0';
  const fotoUrl = producto.foto || producto.foto_principal || producto.fotos?.find(f => f.es_principal)?.url || producto.fotos?.[0]?.url || null;

  if (producto.variantes?.length) {
    producto.variantes.forEach((v) => {
      const stock = parseInt(v.stock_actual ?? v.stock ?? 0, 10);
      const isActivo = v.activo !== false && v.activo !== 0 && v.activo !== '0';
      const agotado = prodInactivo || !isActivo || stock <= 0;
      const tallaStr = getTalla(v);
      const colorStr = getColor(v);
      const colorHex = getColorHex(v);
      results.push({
        tipo: 'variante',
        id: v.id_variante ?? v.id,
        nombre: producto.nombre || producto.nombre_p,
        detalle: [tallaStr, colorStr].filter(Boolean).join(' / ') || 'Variante',
        talla: tallaStr,
        color: colorStr,
        color_hex: colorHex,
        precio: parseFloat(v.precio_venta ?? producto.precio_venta_base ?? 0),
        stock_disponible: Math.max(0, stock),
        agotado,
        estado_label: !isActivo ? 'Inactiva' : stock <= 0 ? 'Agotado' : null,
        codigo_barra: v.codigo_barra ?? v.codigo ?? '',
        id_variante: v.id_variante ?? v.id,
        id_pieza: null,
        foto: v.imagen_url || v.foto || fotoUrl,
      });
    });
  }
  if (producto.piezas_unicas?.length) {
    producto.piezas_unicas.forEach((p) => {
      const estadoStr = String(p.estado || '').toLowerCase();
      const disponible = !prodInactivo && estadoStr === 'disponible';
      const tallaStr = getTalla(p);
      const colorStr = getColor(p);
      const colorHex = getColorHex(p);
      results.push({
        tipo: 'pieza',
        id: p.id_pieza ?? p.id,
        nombre: producto.nombre || producto.nombre_p,
        detalle: [tallaStr, colorStr].filter(Boolean).join(' / ') || 'P. Única',
        talla: tallaStr,
        color: colorStr,
        color_hex: colorHex,
        precio: parseFloat(p.precio_venta ?? producto.precio_venta_base ?? 0),
        stock_disponible: disponible ? 1 : 0,
        agotado: !disponible,
        estado_label: disponible ? null : (estadoStr ? estadoStr.replace('_', ' ') : 'Agotado'),
        codigo_barra: p.codigo_barra ?? p.codigo ?? '',
        id_variante: null,
        id_pieza: p.id_pieza ?? p.id,
        foto: p.imagen_url || p.foto || fotoUrl,
      });
    });
  }
  return results;
};

/**
 * Detecta si el código escaneado corresponde a una variante/pieza agotada o no disponible,
 * o si todo el producto está sin stock.
 */
const getOutOfStockScanMessage = (producto, cleanCode) => {
  if (!producto) return null;
  const nombreProd = producto.nombre || producto.nombre_p || 'Producto';

  if (producto.activo === false || producto.activo === 0 || producto.activo === '0') {
    return `Producto agotado / inactivo: "${nombreProd}" no está disponible para la venta.`;
  }

  if (producto.variantes?.length) {
    const varMatch = producto.variantes.find((v) =>
      matchesBarcode(v.codigo_barra ?? v.codigo, cleanCode)
    );
    if (varMatch) {
      const stock = parseInt(varMatch.stock_actual ?? varMatch.stock ?? 0, 10);
      const isActivo = varMatch.activo !== false && varMatch.activo !== 0 && varMatch.activo !== '0';
      if (!isActivo || stock <= 0) {
        const detalle = [getTalla(varMatch), getColor(varMatch)].filter(Boolean).join(' / ');
        return `Producto agotado: "${nombreProd}"${detalle ? ` (${detalle})` : ''} no tiene stock disponible.`;
      }
      return null;
    }
  }

  if (producto.piezas_unicas?.length) {
    const piezaMatch = producto.piezas_unicas.find((p) =>
      matchesBarcode(p.codigo_barra ?? p.codigo, cleanCode)
    );
    if (piezaMatch) {
      const estadoStr = String(piezaMatch.estado || '').toLowerCase();
      if (estadoStr !== 'disponible') {
        const detalle = [getTalla(piezaMatch), getColor(piezaMatch)].filter(Boolean).join(' / ');
        const estadoLabel =
          estadoStr === 'vendida' ? 'ya fue vendida' :
          estadoStr === 'alquilada' ? 'se encuentra alquilada' :
          estadoStr === 'en_mantenimiento' ? 'está en mantenimiento' :
          estadoStr === 'baja' ? 'fue dada de baja' : 'no está disponible';
        return `Producto agotado: "${nombreProd}"${detalle ? ` (${detalle})` : ''} ${estadoLabel}.`;
      }
      return null;
    }
  }

  const items = extractItems(producto);
  if (items.length === 0) {
    return `Producto agotado: "${nombreProd}" no tiene stock disponible.`;
  }

  return null;
};

// ─── Blocking Caja Banner ─────────────────────────────────────────────────────
const CajaCerradaBanner = ({ mensaje, onReintentar, onCajaAbierta, onAbrirClick }) => {
  const [showForm, setShowForm]       = useState(false);
  const [monto, setMonto]             = useState('');
  const [observaciones, setObs]       = useState('');
  const [abriendo, setAbriendo]       = useState(false);
  const [errorAbrir, setErrorAbrir]   = useState(null);

  const handleAbrir = async (e) => {
    e.preventDefault();
    if (abriendo) return;
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum < 0) {
      setErrorAbrir('Ingresá un monto válido (puede ser 0).');
      return;
    }
    setAbriendo(true);
    setErrorAbrir(null);
    try {
      await finanzasService.cajas.abrir({ monto_apertura: montoNum, observaciones: observaciones || undefined });
      onCajaAbierta();
    } catch (err) {
      setErrorAbrir(err?.response?.data?.message || 'No se pudo abrir la caja.');
    } finally {
      setAbriendo(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center animate-fade-in">
      <div className="text-center max-w-sm w-full px-2">
        <div className="w-20 h-20 rounded-3xl bg-amber-100 flex items-center justify-center mx-auto mb-5 border-2 border-amber-200">
          <Lock size={36} className="text-amber-500" />
        </div>
        <h2 className="text-lg font-black text-neutral-800 mb-2">Caja Cerrada</h2>
        <p className="text-sm text-neutral-500 leading-relaxed mb-5">
          {mensaje || 'No hay ninguna caja abierta en este momento. Debés abrir caja antes de iniciar una venta.'}
        </p>

        {!showForm ? (
          <>
            <button
              type="button"
              onClick={onAbrirClick ? onAbrirClick : () => setShowForm(true)}
              className="w-full flex items-center justify-center gap-2 bg-[#E31E24] hover:bg-[#c8181d] text-white text-sm font-bold py-3 px-5 rounded-2xl transition-all mb-3 cursor-pointer shadow-sm"
            >
              <KeyRound size={15} />
              Aperturar Caja
            </button>
            <button
              type="button"
              onClick={onReintentar}
              className="flex items-center gap-2 mx-auto text-xs font-bold text-neutral-500 hover:text-neutral-700 transition-all cursor-pointer"
            >
              <RefreshCw size={13} />
              Verificar nuevamente
            </button>
          </>
        ) : (
          <form onSubmit={handleAbrir} className="bg-white border border-neutral-200 rounded-2xl p-5 text-left shadow-sm">
            <p className="text-sm font-bold text-neutral-700 mb-4 flex items-center gap-2">
              <KeyRound size={15} className="text-[#E31E24]" />
              Abrir Caja del Día
            </p>
            <label className="block text-xs font-semibold text-neutral-500 mb-1">Monto de apertura (Bs)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={monto}
              onChange={e => setMonto(e.target.value)}
              placeholder="0.00"
              required
              className="w-full border border-neutral-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-800 mb-3 focus:outline-none focus:ring-2 focus:ring-[#E31E24]/30 focus:border-[#E31E24]"
            />
            <label className="block text-xs font-semibold text-neutral-500 mb-1">Observaciones (opcional)</label>
            <input
              type="text"
              value={observaciones}
              onChange={e => setObs(e.target.value)}
              placeholder="Ej: Apertura turno mañana"
              className="w-full border border-neutral-200 rounded-xl px-3 py-2.5 text-sm text-neutral-700 mb-4 focus:outline-none focus:ring-2 focus:ring-[#E31E24]/30 focus:border-[#E31E24]"
            />
            {errorAbrir && (
              <p className="text-xs text-red-600 font-semibold mb-3 flex items-center gap-1">
                <AlertCircle size={12} /> {errorAbrir}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setShowForm(false); setErrorAbrir(null); }}
                className="flex-1 border border-neutral-200 text-neutral-600 text-sm font-semibold py-2.5 rounded-xl hover:bg-neutral-50 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={abriendo}
                className="flex-1 bg-[#E31E24] hover:bg-[#c8181d] disabled:opacity-60 text-white text-sm font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {abriendo ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
                {abriendo ? 'Abriendo...' : 'Confirmar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// ─── Cart Line Item ───────────────────────────────────────────────────────────
const CartItem = ({ item, onQtyChange, onRemove }) => {
  const esPieza = item.tipo === 'pieza';
  const [imgError, setImgError] = useState(false);
  const imgSrc = item.foto || item.foto_principal || item.imagen_url || null;

  return (
    <div className="flex items-center gap-2.5 py-2 border-b border-neutral-100/90 last:border-0 hover:bg-neutral-50/60 transition-colors animate-fade-in-up group min-h-[54px] text-xs">
      
      {/* 1. THUMBNAIL con Foto Real (mismo tamaño que búsqueda w-16 h-16) */}
      <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border border-neutral-200/80 bg-neutral-100 flex items-center justify-center relative shadow-2xs">
        {imgSrc && !imgError ? (
          <img
            src={formatImgUrl(imgSrc)}
            alt={item.nombre}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <DressPlaceholder iconSize={26} showLabel={false} className="w-full h-full" />
        )}
      </div>

      {/* 2. NOMBRE + VARIANTE + SKU TOOLTIP */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center gap-1.5 min-w-0">
          <p 
            className="font-bold text-xs text-neutral-800 leading-tight truncate cursor-default" 
            title={`${item.nombre}${item.codigo_barra ? ` (Código: ${item.codigo_barra})` : ''}`}
          >
            {item.nombre}
          </p>
          {item.codigo_barra && (
            <span 
              className="hidden lg:inline-block text-[9px] font-mono text-neutral-400 bg-neutral-100 px-1 py-0.2 rounded border border-neutral-200/60 shrink-0"
              title={`Código de barra / SKU: ${item.codigo_barra}`}
            >
              {item.codigo_barra}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
          <span className="text-[11px] font-semibold text-neutral-500 truncate leading-none">
            {item.detalle || 'Talla/Color único'}
          </span>
          {esPieza && (
            <Badge variant="neutral" className="text-[8px] px-1 py-0 leading-none h-3.5 flex items-center shrink-0">
              Única
            </Badge>
          )}
        </div>
      </div>

      {/* 3. SELECTOR DE CANTIDAD (Alineado en la MISMA FILA, botones 24x24px, táctil optimizado) */}
      <div className="flex items-center gap-0.5 bg-neutral-100/90 rounded-lg p-0.5 border border-neutral-200/70 shrink-0">
        <button
          type="button"
          disabled={esPieza || item.cantidad <= 1}
          onClick={() => onQtyChange(item._key, item.cantidad - 1)}
          className="w-6 h-6 min-w-[24px] min-h-[24px] rounded-md flex items-center justify-center text-neutral-600 hover:bg-white hover:text-neutral-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer touch-manipulation active:scale-95"
          title="Disminuir cantidad"
        >
          <Minus size={11} strokeWidth={2.5} />
        </button>

        <span className="text-xs font-black text-neutral-800 w-5 text-center select-none">
          {item.cantidad}
        </span>

        <button
          type="button"
          disabled={esPieza || item.cantidad >= item.stock_disponible}
          onClick={() => onQtyChange(item._key, item.cantidad + 1)}
          className="w-6 h-6 min-w-[24px] min-h-[24px] rounded-md flex items-center justify-center text-neutral-600 hover:bg-white hover:text-neutral-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer touch-manipulation active:scale-95"
          title="Aumentar cantidad"
        >
          <Plus size={11} strokeWidth={2.5} />
        </button>
      </div>

      {/* 4. PRECIO TOTAL Y PRECIO UNITARIO */}
      <div className="flex flex-col items-end justify-center shrink-0 text-right min-w-[62px] pl-1">
        <span className="text-xs font-black text-neutral-900 leading-tight">
          {fmt(item.subtotal)}
        </span>
        {item.cantidad > 1 && (
          <span className="text-[9px] text-neutral-400 font-medium leading-none mt-0.5">
            {fmt(item.precio)} c/u
          </span>
        )}
      </div>

      {/* 5. ELIMINAR 🗑️ */}
      <button
        type="button"
        onClick={() => onRemove(item._key)}
        className="w-6 h-6 rounded-lg flex items-center justify-center text-neutral-300 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer shrink-0"
        title="Eliminar del carrito"
      >
        <Trash2 size={13} />
      </button>

    </div>
  );
};

// ─── Product Result Card with Image & Expand/Collapse Toggle ───────────────────
const ProductResultCard = ({ producto, onAddItem, searchTerm = '' }) => {
  const items = extractItems(producto);
  const allItems = extractAllItemsForCard(producto);
  const cleanSearch = String(searchTerm || '').trim().toLowerCase();

  const matchesSearchTerm = (item) => {
    if (!cleanSearch) return false;
    const code = String(item.codigo_barra || '').toLowerCase();
    return code.includes(cleanSearch) || matchesBarcode(item.codigo_barra, cleanSearch);
  };

  const hasVariantMatch = cleanSearch.length >= 2 && allItems.some(matchesSearchTerm);
  const orderedItems = hasVariantMatch
    ? [...allItems].sort((a, b) => (matchesSearchTerm(b) ? 1 : 0) - (matchesSearchTerm(a) ? 1 : 0))
    : allItems;

  const [expanded, setExpanded] = useState(hasVariantMatch);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (hasVariantMatch) setExpanded(true);
  }, [hasVariantMatch, cleanSearch]);

  const fotoUrl = producto.foto || producto.foto_principal || producto.fotos?.find(f => f.es_principal)?.url || producto.fotos?.[0]?.url || null;
  const precioBase = producto.precio_venta_base ?? producto.precio_base ?? producto.precio_venta ?? allItems[0]?.precio ?? 0;
  const totalStock = items.reduce((acc, it) => acc + (it.stock_disponible || 0), 0);

  if (!allItems.length) {
    return (
      <div className="bg-neutral-50 border border-neutral-200/80 rounded-2xl overflow-hidden mb-3 px-3.5 py-2.5 flex items-center justify-between gap-3 opacity-80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-neutral-200 bg-neutral-100 flex items-center justify-center grayscale">
            {fotoUrl && !imgError ? (
              <img
                src={formatImgUrl(fotoUrl)}
                alt={producto.nombre || 'Producto'}
                className="w-full h-full object-cover"
                onError={() => setImgError(true)}
              />
            ) : (
              <DressPlaceholder iconSize={20} showLabel={false} className="w-full h-full" />
            )}
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-black text-neutral-700 truncate">
              {producto.nombre || producto.nombre_p}
            </h4>
            <span className="text-[10px] font-bold text-neutral-400">
              {fmt(precioBase)} · Sin stock disponible
            </span>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-black uppercase shrink-0">
          Agotado
        </span>
      </div>
    );
  }

  return (
    <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-xs overflow-hidden mb-3 animate-fade-in transition-all">
      {/* Product Header Row with Photo, Name, Price, and Expand/Collapse Arrow */}
      <div 
        onClick={() => setExpanded(!expanded)}
        className={`px-3.5 py-2.5 bg-white hover:bg-neutral-50/90 ${expanded ? 'border-b border-neutral-200/70 bg-neutral-50/60' : ''} flex items-center justify-between gap-3 cursor-pointer transition-colors select-none`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {/* Thumbnail Image: Imagen Completa sin bordes blancos internos */}
          <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border border-neutral-200/80 bg-neutral-100 flex items-center justify-center relative shadow-2xs">
            {fotoUrl && !imgError ? (
              <img 
                src={formatImgUrl(fotoUrl)} 
                alt={producto.nombre || 'Producto'} 
                className="w-full h-full object-cover"
                onError={() => setImgError(true)}
              />
            ) : (
              <DressPlaceholder iconSize={26} showLabel={false} className="w-full h-full" />
            )}
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-black text-neutral-900 truncate" title={producto.nombre}>
                {producto.nombre || producto.nombre_p}
              </h4>
              {producto.marca?.nombre && (
                <span className="text-[9px] font-bold bg-neutral-200/80 text-neutral-600 px-1.5 py-0.2 rounded uppercase shrink-0">
                  {producto.marca.nombre}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-[11px] font-extrabold text-[#E31E24]">
                {fmt(precioBase)} <span className="text-[9px] font-medium text-neutral-400">base</span>
              </span>
              <span className="text-neutral-300">•</span>
              <span className="text-[10px] font-bold text-neutral-500">
                {allItems.length} {allItems.length === 1 ? 'variante' : 'variantes'} ({totalStock} en stock)
              </span>
              {items.length === 0 && (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200 text-[9px] font-black uppercase">
                  Agotado
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Dropdown Toggle Arrow */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            className="w-7 h-7 rounded-lg bg-white border border-neutral-200/80 flex items-center justify-center text-neutral-500 hover:text-neutral-800 hover:bg-neutral-50 transition-all cursor-pointer shadow-2xs"
            title={expanded ? "Ocultar variantes" : "Ver variantes"}
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
          >
            <ChevronDown 
              size={15} 
              className={`transform transition-transform duration-200 ${expanded ? 'rotate-180 text-[#E31E24]' : ''}`} 
            />
          </button>
        </div>
      </div>

      {/* Collapsible Variants List */}
      {expanded && (
        <div className="divide-y divide-neutral-100 bg-white animate-fade-in">
          {orderedItems.map((item) => {
            const isMatched = matchesSearchTerm(item);
            return (
            <div
              key={buildCartKey(item.tipo, item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 transition-colors group ${
                item.agotado
                  ? isMatched
                    ? 'bg-rose-50/80 border-l-4 border-l-rose-500'
                    : 'bg-neutral-50/70 opacity-75'
                  : isMatched
                  ? 'bg-emerald-50/40 hover:bg-[#E31E24]/5 border-l-4 border-l-[#E31E24]'
                  : 'hover:bg-[#E31E24]/5'
              }`}
            >
              {/* Variant Details & Swatches */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {item.color_hex && (
                  <span 
                    className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0 shadow-2xs" 
                    style={{ backgroundColor: item.color_hex }}
                    title={item.color || ''}
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-xs font-bold ${item.agotado ? 'text-neutral-500' : 'text-neutral-800'}`}>
                      {item.detalle || 'Talla única'}
                    </span>
                    {item.tipo === 'pieza' && (
                      <Badge variant="neutral" className="text-[8px] px-1 py-0 h-4 flex items-center">
                        P. única
                      </Badge>
                    )}
                  </div>
                  {item.codigo_barra && (
                    <span className="text-[10px] text-neutral-400 font-mono flex items-center gap-1 mt-0.5">
                      <Barcode size={11} className="text-neutral-400 shrink-0" />
                      {item.codigo_barra}
                    </span>
                  )}
                </div>
              </div>

              {/* Price, Stock & Quick Add Button / Agotado Badge */}
              <div className="flex items-center gap-3 shrink-0 ml-2">
                <div className="text-right">
                  <div className={`text-xs font-black ${item.agotado ? 'text-neutral-500' : 'text-neutral-900'}`}>{fmt(item.precio)}</div>
                  <div className={`text-[10px] font-bold ${
                    item.agotado
                      ? 'text-rose-600'
                      : item.stock_disponible <= 2
                      ? 'text-amber-600'
                      : 'text-neutral-400'
                  }`}>
                    Stock: {item.stock_disponible}
                  </div>
                </div>

                {item.agotado ? (
                  <span
                    className="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wide shrink-0 select-none"
                    title="Sin stock disponible"
                  >
                    {item.estado_label || 'Agotado'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddItem(item)}
                    className="bg-[#E31E24] hover:bg-[#C6151B] active:scale-95 text-white font-bold text-xs py-1.5 px-3 rounded-xl shadow-sm shadow-[#E31E24]/20 flex items-center gap-1 transition-all cursor-pointer"
                    title="Agregar al carrito"
                  >
                    <Plus size={13} strokeWidth={3} />
                    <span>Agregar</span>
                  </button>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ─── Main POS Page ────────────────────────────────────────────────────────────
const VentaPOSPage = () => {
  const { showToast } = useToast();

  // ── Caja state ──
  const [cajaStatus, setCajaStatus] = useState('loading'); // 'loading' | 'abierta' | 'cerrada'
  const [cajaData, setCajaData] = useState(null);
  const [cajaMensaje, setCajaMensaje] = useState(null);
  const [showAperturaModal, setShowAperturaModal] = useState(false);


  // ── Sale state ──
  const [carrito, setCarrito] = useState([]);
  const carritoRef = useRef([]);
  useEffect(() => {
    carritoRef.current = carrito;
  }, [carrito]);
  const [metodosPago, setMetodosPago] = useState([]);
  const [idMetodoPago, setIdMetodoPago] = useState(null);
  const [pagoMixto, setPagoMixto] = useState(false);
  const [idMetodoQrMixto, setIdMetodoQrMixto] = useState(null);
  const [montoQrMixto, setMontoQrMixto] = useState('');
  const [montoEfectivoMixto, setMontoEfectivoMixto] = useState('');
  const [montoRecibido, setMontoRecibido] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [errorVenta, setErrorVenta] = useState(null);
  const [ventaExitosa, setVentaExitosa] = useState(null);
  const [showTicket, setShowTicket] = useState(false);
  const [scanFeedback, setScanFeedback] = useState(null);

  // ── Derived: payment method ──
  const metodoPagoActual = metodosPago.find((m) => (m.id ?? m.id_metodo_p) === idMetodoPago);
  const esEfectivo = !pagoMixto && metodoPagoActual?.nombre?.toLowerCase().includes('efectivo');
  const metodoEfectivoObj = metodosPago.find((m) => (m.nombre ?? '').toLowerCase().includes('efectivo'));
  const metodosDigitales = metodosPago.filter((m) => !(m.nombre ?? '').toLowerCase().includes('efectivo'));
  const metodoQrObj = metodosDigitales.find((m) => (m.id ?? m.id_metodo_p) === idMetodoQrMixto)
    || metodosDigitales.find((m) => {
      const n = (m.nombre ?? '').toLowerCase();
      return n.includes('qr') || n.includes('transfer');
    })
    || metodosDigitales[0];

  // ── Derived: totals ──
  const subtotal = carrito.reduce((acc, l) => acc + l.subtotal, 0);
  const total = subtotal;
  const qrMixtoNum = Math.max(0, parseFloat(montoQrMixto) || 0);
  const efecMixtoNum = Math.max(0, parseFloat(montoEfectivoMixto) || 0);
  const mixtoSumCents = Math.round((qrMixtoNum + efecMixtoNum) * 100);
  const totalCents = Math.round(total * 100);
  const mixtoValido = pagoMixto
    && Boolean(metodoEfectivoObj && metodoQrObj)
    && qrMixtoNum > 0
    && efecMixtoNum > 0
    && mixtoSumCents === totalCents;

  const montoNum = parseFloat(montoRecibido) || 0;
  const baseEfectivoCambio = pagoMixto ? efecMixtoNum : total;
  const cambio = (esEfectivo || pagoMixto) && montoNum > 0 && montoNum >= baseEfectivoCambio
    ? montoNum - baseEfectivoCambio
    : 0;
  const montoInsuficiente = (esEfectivo || pagoMixto) && montoNum > 0 && montoNum < baseEfectivoCambio;

  // ── Derived: can confirm ──
  // Cash: allow Cobrar if montoRecibido is empty (null pago) OR if montoRecibido >= total
  // Non-cash: always allow if carrito non-empty and method selected
  const montoOk = pagoMixto
    ? (mixtoValido && (montoRecibido === '' || montoNum >= efecMixtoNum))
    : (!esEfectivo || montoRecibido === '' || montoNum >= total);
  const puedeConfirmar = carrito.length > 0 && (pagoMixto || idMetodoPago !== null) && !confirmando && montoOk;

  // ── Check caja on mount ──
  const verificarCaja = useCallback(async () => {
    setCajaStatus('loading');
    try {
      const res = await http.get('/cajas/activa');
      // El endpoint retorna { activa, caja: { id_caja, fecha_apertura, ... }, resumen, movimientos }
      const data = res.data?.data ?? null;
      if (data && data.activa) {
        setCajaData(data?.caja ?? data);
        setCajaStatus('abierta');
      } else {
        setCajaData(null);
        setCajaMensaje(res.data?.message || 'No hay ninguna caja abierta en este momento.');
        setCajaStatus('cerrada');
      }
    } catch (err) {
      setCajaData(null);
      const msg =
        err?.response?.data?.message ||
        'No hay ninguna caja abierta en este momento.';
      setCajaMensaje(msg);
      setCajaStatus('cerrada');
    }
  }, []);

  useEffect(() => { verificarCaja(); }, [verificarCaja]);

  // Cleanup: cancelar búsqueda en vuelo al desmontar el componente
  useEffect(() => {
    return () => {
      if (searchControllerRef.current) searchControllerRef.current.abort();
    };
  }, []);

  // ── Load métodos de pago ──
  useEffect(() => {
    ventasService.metodosPago
      .listar()
      .then((res) => {
        const rawList = res.data?.data ?? res.data ?? [];
        const list = rawList.filter((m) => {
          const n = (m.nombre ?? '').toLowerCase();
          return !n.includes('tarjeta') && !n.includes('transferencia');
        });
        const finalList = list.length > 0 ? list : rawList;
        setMetodosPago(finalList);
        if (finalList.length > 0) {
          const efec = finalList.find((m) => (m.nombre ?? '').toLowerCase().includes('efectivo'));
          const def = efec || finalList[0];
          setIdMetodoPago(def.id ?? def.id_metodo_p);
        }
      })
      .catch(() => {});
  }, []);

  // ── Add to cart ──
  const agregarAlCarrito = useCallback((item) => {
    const key = buildCartKey(item.tipo, item.id);
    setCarrito((prev) => {
      const existente = prev.find((l) => l._key === key);
      if (existente) {
        if (item.tipo === 'pieza') return prev;
        if (existente.cantidad >= item.stock_disponible) return prev;
        return prev.map((l) =>
          l._key === key
            ? { ...l, cantidad: l.cantidad + 1, subtotal: (l.cantidad + 1) * l.precio }
            : l
        );
      }
      return [...prev, { ...item, _key: key, cantidad: 1, subtotal: item.precio }];
    });
    setErrorVenta(null);
  }, []);

  // ── Global scanner / Barcode lookup ──
  const handleGlobalScan = useCallback(
    async (codigo) => {
      if (cajaStatus !== 'abierta') return; // block if no caja
      setScanFeedback(null);
      const cleanCode = String(codigo || '').trim();
      if (!cleanCode) return;

      try {
        const res = await inventarioService.productos.buscarPorCodigo(cleanCode);
        const producto = res.data?.data ?? res.data;
        if (!producto) {
          const msg = `Código no encontrado: ${cleanCode}`;
          setScanFeedback({ tipo: 'error', msg });
          showToast(msg, 'error');
          setBusqueda(cleanCode);
          setResultados([]);
          return;
        }
        const items = extractItems(producto);
        const exacto = items.find((i) => matchesBarcode(i.codigo_barra, cleanCode));
        const agotadoMsg = !exacto ? getOutOfStockScanMessage(producto, cleanCode) : null;

        const intentarAgregar = (item, labelOk) => {
          const key = buildCartKey(item.tipo, item.id);
          const existente = carritoRef.current.find((l) => l._key === key);
          if (existente) {
            if (item.tipo === 'pieza') {
              const msg = `Producto no disponible: la pieza "${item.nombre}" ya está en el carrito.`;
              setScanFeedback({ tipo: 'error', msg });
              showToast(msg, 'warning');
              return;
            }
            if (existente.cantidad >= item.stock_disponible) {
              const msg = `Producto agotado en stock: "${item.nombre} (${item.detalle})" solo tiene ${item.stock_disponible} unidad(es) disponible(s).`;
              setScanFeedback({ tipo: 'error', msg });
              showToast(msg, 'warning');
              return;
            }
          }
          agregarAlCarrito(item);
          setScanFeedback({ tipo: 'ok', msg: labelOk });
          showToast(labelOk, 'success');
        };

        if (exacto) {
          intentarAgregar(exacto, `"${exacto.nombre} (${exacto.detalle})" agregado al carrito`);
          setBusqueda(cleanCode);
          setResultados([]);
        } else if (agotadoMsg) {
          setScanFeedback({ tipo: 'error', msg: agotadoMsg });
          showToast(agotadoMsg, 'warning');
          setBusqueda(cleanCode);
          setResultados([producto]);
        } else if (items.length === 1) {
          intentarAgregar(items[0], `"${items[0].nombre}" agregado al carrito`);
          setBusqueda(cleanCode);
          setResultados([]);
        } else if (items.length > 1) {
          setResultados([producto]);
          setBusqueda(cleanCode);
          setScanFeedback({ tipo: 'ok', msg: `Seleccioná una variante de "${producto.nombre}"` });
        } else {
          const msg = `Producto agotado: no hay stock disponible para el código ${cleanCode}`;
          setScanFeedback({ tipo: 'error', msg });
          showToast(msg, 'warning');
          setBusqueda(cleanCode);
          setResultados([producto]);
        }
      } catch {
        // Fallback: search by text/sku
        try {
          const searchRes = await inventarioService.productos.listar({ buscar: cleanCode, activo: 1 });
          const searchList = searchRes.data?.data ?? [];
          if (searchList.length > 0) {
            for (const foundProd of searchList) {
              const pItems = extractItems(foundProd);
              const pExacto = pItems.find(i => matchesBarcode(i.codigo_barra, cleanCode));
              if (pExacto) {
                const key = buildCartKey(pExacto.tipo, pExacto.id);
                const existente = carritoRef.current.find((l) => l._key === key);
                if (existente && (pExacto.tipo === 'pieza' || existente.cantidad >= pExacto.stock_disponible)) {
                  const msg = `Producto agotado en stock: "${pExacto.nombre} (${pExacto.detalle})" alcanzó el límite disponible.`;
                  setScanFeedback({ tipo: 'error', msg });
                  showToast(msg, 'warning');
                } else {
                  agregarAlCarrito(pExacto);
                  const msg = `"${pExacto.nombre} (${pExacto.detalle})" agregado al carrito`;
                  setScanFeedback({ tipo: 'ok', msg });
                  showToast(msg, 'success');
                }
                setBusqueda(cleanCode);
                setResultados([]);
                return;
              }
              const pAgotado = getOutOfStockScanMessage(foundProd, cleanCode);
              if (pAgotado) {
                setScanFeedback({ tipo: 'error', msg: pAgotado });
                showToast(pAgotado, 'warning');
                setBusqueda(cleanCode);
                setResultados([foundProd]);
                return;
              }
            }
            if (searchList.length === 1) {
              const singleItems = extractItems(searchList[0]);
              if (singleItems.length === 1) {
                const item = singleItems[0];
                const key = buildCartKey(item.tipo, item.id);
                const existente = carritoRef.current.find((l) => l._key === key);
                if (existente && (item.tipo === 'pieza' || existente.cantidad >= item.stock_disponible)) {
                  const msg = `Producto agotado en stock: "${item.nombre}" alcanzó el límite disponible.`;
                  setScanFeedback({ tipo: 'error', msg });
                  showToast(msg, 'warning');
                } else {
                  agregarAlCarrito(item);
                  const msg = `"${item.nombre}" agregado al carrito`;
                  setScanFeedback({ tipo: 'ok', msg });
                  showToast(msg, 'success');
                }
                setBusqueda(cleanCode);
                setResultados([]);
                return;
              }
            }
            setResultados(searchList);
            setBusqueda(cleanCode);
          } else {
            const msg = `Código no encontrado: ${cleanCode}`;
            setScanFeedback({ tipo: 'error', msg });
            showToast(msg, 'error');
            setBusqueda(cleanCode);
            setResultados([]);
          }
        } catch {
          const msg = `Código no encontrado: ${cleanCode}`;
          setScanFeedback({ tipo: 'error', msg });
          showToast(msg, 'error');
          setBusqueda(cleanCode);
          setResultados([]);
        }
      }
      setTimeout(() => setScanFeedback(null), 3500);
    },
    [agregarAlCarrito, cajaStatus, showToast]
  );

  useBarcodeScanner({ onScan: handleGlobalScan, enabled: !showTicket && cajaStatus === 'abierta' });

  // ── Manual search con AbortController y requestId para evitar race conditions y memory leaks ──
  const searchControllerRef = useRef(null);
  const searchRequestIdRef = useRef(0);

  const handleManualSearch = useCallback(async (texto) => {
    setBusqueda(texto);
    if (!texto || texto.length < 2) { 
      if (searchControllerRef.current) searchControllerRef.current.abort();
      setResultados([]); 
      setBuscando(false);
      return; 
    }

    // Cancelar búsqueda anterior si hay una en vuelo
    if (searchControllerRef.current) searchControllerRef.current.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    const currentReqId = ++searchRequestIdRef.current;

    setBuscando(true);
    try {
      const res = await inventarioService.productos.listar(
        { buscar: texto, activo: 1 },
        { signal: controller.signal }
      );
      if (currentReqId === searchRequestIdRef.current) {
        setResultados(res.data?.data ?? []);
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError' && currentReqId === searchRequestIdRef.current) {
        setResultados([]);
      }
    } finally {
      if (currentReqId === searchRequestIdRef.current) {
        setBuscando(false);
      }
    }
  }, []);

  // ── Cart ops ──
  const cambiarCantidad = (key, nuevaCantidad) => {
    setCarrito((prev) =>
      prev.map((l) =>
        l._key === key ? { ...l, cantidad: nuevaCantidad, subtotal: nuevaCantidad * l.precio } : l
      )
    );
  };
  const quitarLinea = (key) => setCarrito((prev) => prev.filter((l) => l._key !== key));
  const limpiarCarrito = () => {
    setCarrito([]);
    setMontoRecibido('');
    setMontoQrMixto('');
    setMontoEfectivoMixto('');
    setPagoMixto(false);
    setClienteNombre('');
    setErrorVenta(null);
    setBusqueda('');
    setResultados([]);
  };

  // ── Confirm sale ──
  const confirmarVenta = async () => {
    if (!puedeConfirmar) return;
    setConfirmando(true);
    setErrorVenta(null);

    const detallesPayload = carrito.map((l) => ({
      id_variante: l.id_variante ?? null,
      id_pieza: l.id_pieza ?? null,
      cantidad: l.cantidad,
    }));

    const payload = pagoMixto
      ? {
          cliente_nombre: clienteNombre.trim() || null,
          pagos: [
            { id_metodo_pago: metodoEfectivoObj.id ?? metodoEfectivoObj.id_metodo_p, monto: Number(efecMixtoNum.toFixed(2)) },
            { id_metodo_pago: metodoQrObj.id ?? metodoQrObj.id_metodo_p, monto: Number(qrMixtoNum.toFixed(2)) },
          ],
          detalles: detallesPayload,
          ...(montoRecibido !== ''
            ? { monto_recibido: parseFloat(montoRecibido), cambio: parseFloat(cambio.toFixed(2)) }
            : { monto_recibido: Number(efecMixtoNum.toFixed(2)), cambio: 0.0 }),
        }
      : {
          cliente_nombre: clienteNombre.trim() || null,
          id_metodo_pago: idMetodoPago,
          detalles: detallesPayload,
          ...(esEfectivo
            ? montoRecibido !== ''
              ? { monto_recibido: parseFloat(montoRecibido), cambio: parseFloat(cambio.toFixed(2)) }
              : { monto_recibido: parseFloat(total.toFixed(2)), cambio: 0.0 }
            : {}),
        };

    try {
      const res = await ventasService.ventas.crear(payload);
      const nuevaVenta = res.data?.data;
      setVentaExitosa(nuevaVenta);
      setShowTicket(true);
      limpiarCarrito();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        'Error al registrar la venta. Verificá el stock y que la caja siga abierta.';
      setErrorVenta(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setConfirmando(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full font-sans">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 shrink-0">
        {/* Left: Title */}
        <div className="flex items-center gap-2 shrink-0">
          <h1 className="text-xl font-extrabold text-neutral-800 tracking-tight flex items-center gap-2">
            <Zap size={20} className="text-[#E31E24]" />
            Venta Rápida — POS
          </h1>
        </div>

        {/* Center: Caja Status Badge */}
        <div className="flex items-center justify-center flex-1 w-full sm:w-auto">
          {cajaStatus === 'loading' && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-100/80 border border-neutral-200/60">
              <Loader2 size={12} className="animate-spin text-neutral-400" />
              <span className="text-xs text-neutral-500 font-semibold">Verificando caja...</span>
            </div>
          )}
          {cajaStatus === 'abierta' && cajaData && (
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl border border-emerald-200/80 bg-emerald-50 shadow-2xs">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block animate-pulse shrink-0" />
              <span className="text-sm text-emerald-800 font-extrabold">
                Caja abierta desde {fmtHora(cajaData.fecha_apertura)}
                {cajaData.usuario_apertura?.nombre && ` · ${cajaData.usuario_apertura.nombre}`}
              </span>
            </div>
          )}
          {cajaStatus === 'cerrada' && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl border border-amber-200 bg-amber-50">
              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
              <span className="text-xs text-amber-700 font-bold">Sin caja abierta</span>
            </div>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center justify-end gap-2 shrink-0 sm:min-w-[120px]">
          {carrito.length > 0 && cajaStatus === 'abierta' && (
            <button
              type="button"
              onClick={limpiarCarrito}
              className="flex items-center gap-1.5 text-xs font-bold text-neutral-400 hover:text-rose-600 transition-all cursor-pointer bg-neutral-50 hover:bg-rose-50 px-2.5 py-1.5 rounded-xl border border-neutral-200/60"
            >
              <RefreshCw size={13} />
              Limpiar carrito
            </button>
          )}
        </div>
      </div>

      {/* ── Loading caja ── */}
      {cajaStatus === 'loading' && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-neutral-400">
            <Loader2 size={32} className="animate-spin mx-auto mb-3" />
            <p className="text-xs font-semibold">Verificando estado de caja...</p>
          </div>
        </div>
      )}

      {/* ── Main POS UI ── */}
      {cajaStatus !== 'loading' && (
        <>
          {/* Banner preventivo si la caja está cerrada */}
          {cajaStatus === 'cerrada' && (
            <div className="mb-4 bg-amber-500 text-white p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-fade-in shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-xl">
                  <Lock size={18} />
                </div>
                <div>
                  <p className="text-xs font-black tracking-tight">Caja cerrada — abre un turno para registrar ventas</p>
                  <p className="text-[11px] text-amber-100 font-medium">Podés armar el carrito de compra, pero debés aperturar turno antes de cobrar.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAperturaModal(true)}
                className="px-4 py-2 bg-white hover:bg-amber-50 text-amber-900 text-xs font-black rounded-xl transition-all cursor-pointer shadow-xs shrink-0 flex items-center gap-1.5"
              >
                <KeyRound size={14} />
                Abrir caja
              </button>
            </div>
          )}
          {/* Scan feedback toast */}
          {scanFeedback && (
            <div
              className={`mb-3 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold animate-fade-in shrink-0 ${
                scanFeedback.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {scanFeedback.tipo === 'ok'
                ? <CheckCircle2 size={14} />
                : <AlertCircle size={14} />}
              {scanFeedback.msg}
            </div>
          )}

          {/* Two-column POS layout with comfortable balanced widths and independent column alignment */}
          <div className="flex flex-col lg:flex-row items-start gap-5 flex-1 min-h-0">

            {/* LEFT: Search & Product Selection (Wider & Comfortable) */}
            <div className="flex flex-col w-full lg:w-[460px] xl:w-[500px] 2xl:w-[540px] shrink-0 gap-3">
              <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-3.5 shrink-0">
                <div className="flex items-center gap-1.5 mb-2.5">
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                    Buscar Producto
                  </span>
                </div>
                <BarcodeScannerInput
                  value={busqueda}
                  onBarcodeScan={handleGlobalScan}
                  onManualSearch={handleManualSearch}
                  autoFocus
                  placeholder="Escanear código o buscar por nombre..."
                />
                {buscando && (
                  <p className="text-[10px] text-neutral-400 mt-2 flex items-center gap-1.5">
                    <span className="inline-block w-3 h-3 border-2 border-neutral-200 border-t-[#E31E24] rounded-full animate-spin" />
                    Buscando...
                  </p>
                )}
              </div>

              <div className="overflow-y-auto min-h-0 pr-1">
                {resultados.length === 0 && busqueda.length >= 2 && !buscando && (
                  <div className="flex flex-col items-center justify-center py-10 text-neutral-300 gap-2">
                    <Package size={32} />
                    <p className="text-xs font-semibold">Sin resultados para "{busqueda}"</p>
                  </div>
                )}
                {resultados.length === 0 && busqueda.length < 2 && (
                  <div className="flex flex-col items-center justify-center py-14 text-neutral-200 gap-3">
                    <div className="w-16 h-16 rounded-2xl bg-neutral-100 flex items-center justify-center">
                      <Barcode size={32} />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-bold text-neutral-400">Listo para escanear</p>
                      <p className="text-[10px] text-neutral-300 mt-0.5">
                        Apuntá el lector al código de barras<br />o escribí el nombre del producto
                      </p>
                    </div>
                  </div>
                )}
                {resultados.map((prod) => (
                  <ProductResultCard key={prod.id} producto={prod} onAddItem={agregarAlCarrito} searchTerm={busqueda} />
                ))}
              </div>
            </div>

            {/* RIGHT: Cart + Payment (Cleanly shifted to the right with stable height) */}
            <div className="flex flex-col flex-1 min-w-0 gap-3.5 w-full lg:sticky lg:top-4">

              {/* Cart */}
              <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm flex flex-col overflow-hidden w-full">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-100 bg-neutral-50/60 shrink-0">
                  <div className="flex items-center gap-3">
                    <ModernCartIcon size={36} color="#1f2937" className="text-neutral-800 shrink-0" />
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-neutral-900 tracking-tight">Carrito de Venta</span>
                      {carrito.length > 0 && (
                        <span className="bg-[#E31E24] text-white text-xs font-black rounded-full px-2 py-0.5 shadow-xs shadow-[#E31E24]/30 min-w-[22px] text-center">
                          {carrito.length}
                        </span>
                      )}
                    </div>
                  </div>
                  {carrito.length > 0 && (
                    <span className="text-[11px] text-neutral-600 font-bold bg-neutral-200/60 px-2.5 py-1 rounded-lg border border-neutral-200/80">
                      {carrito.reduce((a, l) => a + l.cantidad, 0)} {carrito.reduce((a, l) => a + l.cantidad, 0) === 1 ? 'prenda' : 'prendas'}
                    </span>
                  )}
                </div>

                <div className="overflow-y-auto px-5 py-1 max-h-[300px] min-h-[90px]">
                  {carrito.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-neutral-300 py-10 gap-3">
                      <ModernCartIcon size={44} color="#9ca3af" className="text-neutral-400" />
                      <div className="text-center">
                        <p className="text-xs font-black text-neutral-600">El carrito está vacío</p>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          Agregá productos desde el buscador o lector de código
                        </p>
                      </div>
                    </div>
                  ) : (
                    carrito.map((item) => (
                      <CartItem
                        key={item._key}
                        item={item}
                        onQtyChange={cambiarCantidad}
                        onRemove={quitarLinea}
                      />
                    ))
                  )}
                </div>

                {carrito.length > 0 && (
                  <div className="shrink-0 border-t border-neutral-100 px-5 py-3 bg-neutral-50/50">
                    <div className="flex justify-between text-xs text-neutral-500 mb-1">
                      <span className="font-medium">Subtotal</span>
                      <span className="font-semibold text-neutral-700">{fmt(subtotal)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-black text-neutral-800 uppercase tracking-wide">Total a Cobrar</span>
                      <span className="text-lg font-black text-[#E31E24]">{fmt(total)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Payment panel */}
              <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4 shrink-0">
                <div className="mb-3">
                  <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                    Cliente / Razón Social <span className="font-normal text-neutral-300">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    placeholder="Nombre completo del cliente (opcional)..."
                    className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#E31E24] transition-all"
                  />
                </div>

                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                  Método de Pago
                </p>

                {metodosPago.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {metodosPago.map((m) => {
                      const mid = m.id ?? m.id_metodo_p;
                      const nombre = m.nombre ?? '';
                      const isEfec = nombre.toLowerCase().includes('efectivo');
                      const isCard = nombre.toLowerCase().includes('tarjeta') || nombre.toLowerCase().includes('crédit') || nombre.toLowerCase().includes('debit');
                      const Icon = isEfec ? Banknote : isCard ? CreditCard : Smartphone;
                      return (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => { setPagoMixto(false); setIdMetodoPago(mid); setMontoRecibido(''); }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            !pagoMixto && idMetodoPago === mid
                              ? 'bg-[#E31E24] text-white border-[#E31E24] shadow-md shadow-[#E31E24]/20'
                              : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-[#E31E24]/40 hover:bg-[#E31E24]/5'
                          }`}
                        >
                          <Icon size={13} />
                          {nombre}
                        </button>
                      );
                    })}
                    {metodoEfectivoObj && metodosDigitales.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPagoMixto(true);
                          setMontoRecibido('');
                          if (!idMetodoQrMixto && metodoQrObj) {
                            setIdMetodoQrMixto(metodoQrObj.id ?? metodoQrObj.id_metodo_p);
                          }
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          pagoMixto
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-md'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <Zap size={13} />
                        Mixto (Efectivo + QR)
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-400 mb-3">Cargando métodos de pago...</p>
                )}

                {/* Mixed payment fields */}
                {pagoMixto && (
                  <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 mb-3 space-y-2.5 animate-fade-in">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black text-neutral-600 uppercase tracking-wider">
                        Desglose Pago Mixto (Total: {fmt(total)})
                      </span>
                      {metodosDigitales.length > 1 && (
                        <select
                          value={idMetodoQrMixto ?? (metodoQrObj?.id ?? metodoQrObj?.id_metodo_p ?? '')}
                          onChange={(e) => setIdMetodoQrMixto(Number(e.target.value))}
                          className="text-[11px] font-bold border border-neutral-200 rounded-lg px-2 py-1 bg-white text-neutral-700"
                        >
                          {metodosDigitales.map((md) => (
                            <option key={md.id ?? md.id_metodo_p} value={md.id ?? md.id_metodo_p}>
                              {md.nombre}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">
                          {metodoQrObj?.nombre || 'QR / Transferencia'} (Bs)
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={montoQrMixto}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMontoQrMixto(val);
                            if (val === '') {
                              setMontoEfectivoMixto('');
                              return;
                            }
                            const num = parseFloat(val);
                            if (!isNaN(num) && num >= 0 && num <= total) {
                              setMontoEfectivoMixto((total - num).toFixed(2));
                            }
                          }}
                          placeholder="0.00"
                          className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-sm font-black bg-white focus:outline-none focus:border-[#E31E24]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">
                          Efectivo (Bs)
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={montoEfectivoMixto}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMontoEfectivoMixto(val);
                            if (val === '') {
                              setMontoQrMixto('');
                              return;
                            }
                            const num = parseFloat(val);
                            if (!isNaN(num) && num >= 0 && num <= total) {
                              setMontoQrMixto((total - num).toFixed(2));
                            }
                          }}
                          placeholder="0.00"
                          className="w-full px-3 py-2 border border-neutral-200 rounded-xl text-sm font-black bg-white focus:outline-none focus:border-[#E31E24]"
                        />
                      </div>
                    </div>

                    {total > 0 && (montoQrMixto !== '' || montoEfectivoMixto !== '') && mixtoSumCents !== totalCents && (
                      <p className="text-[10px] font-bold text-rose-600 flex items-center gap-1">
                        <AlertCircle size={11} />
                        La suma ({fmt(qrMixtoNum + efecMixtoNum)}) debe ser igual al total ({fmt(total)}).
                      </p>
                    )}
                  </div>
                )}

                {/* Cash fields: ONLY shown when method is efectivo */}
                {esEfectivo && (
                  <div className="grid grid-cols-2 gap-3 mb-3 animate-fade-in">
                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                        Monto Recibido
                        <span className="text-neutral-300 font-normal ml-1">(opcional)</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">Bs</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={montoRecibido}
                          onChange={(e) => setMontoRecibido(e.target.value)}
                          placeholder={total > 0 ? total.toFixed(2) : '0.00'}
                          className={`w-full pl-9 pr-3 py-2 border rounded-xl text-xs font-bold focus:outline-none transition-all ${
                            montoInsuficiente
                              ? 'border-rose-400 bg-rose-50 text-rose-700'
                              : 'bg-neutral-50 border-neutral-200 focus:border-[#E31E24] text-neutral-800'
                          }`}
                        />
                      </div>
                      {montoInsuficiente && (
                        <p className="text-[9px] text-rose-500 font-semibold mt-0.5 flex items-center gap-0.5">
                          <AlertCircle size={9} />
                          Faltan {fmt(total - montoNum)}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                        Cambio
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-500">Bs</span>
                        <input
                          type="text"
                          readOnly
                          value={cambio > 0 ? cambio.toFixed(2) : '0.00'}
                          className="w-full pl-9 pr-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-black text-emerald-700 cursor-default"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Error from backend */}
                {errorVenta && (
                  <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl p-3 mb-3 animate-shake">
                    <AlertCircle size={14} className="text-rose-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-rose-700 font-semibold leading-snug">{errorVenta}</p>
                  </div>
                )}

                {/* Confirm button */}
                <div title={cajaStatus === 'cerrada' ? 'Caja cerrada — debe abrir un turno antes de poder cobrar la venta' : ''} className="w-full">
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full rounded-xl text-sm font-black gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!puedeConfirmar || cajaStatus !== 'abierta'}
                    loading={confirmando}
                    onClick={confirmarVenta}
                  >
                    <CheckCircle2 size={16} />
                    {confirmando ? 'Procesando...' : `Cobrar${carrito.length > 0 ? ` ${fmt(total)}` : ''}`}
                    {!confirmando && <ChevronRight size={15} className="ml-auto" />}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Ticket modal */}
      {showTicket && ventaExitosa && (
        <TicketModal
          venta={ventaExitosa}
          onClose={() => { setShowTicket(false); setVentaExitosa(null); }}
          onNuevaVenta={() => { setShowTicket(false); setVentaExitosa(null); }}
        />
      )}

      {/* Modal de Apertura de Caja */}
      <AperturaCajaModal
        isOpen={showAperturaModal}
        onClose={() => setShowAperturaModal(false)}
        onSuccess={verificarCaja}
      />
    </div>
  );
};

export default VentaPOSPage;
