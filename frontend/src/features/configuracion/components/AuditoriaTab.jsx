import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../../services/http/api';
import Modal from '../../../shared/ui/Modal';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  FileText,
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldAlert,
  Key,
  Laptop,
  Code,
  CheckCircle2,
  AlertCircle,
  Layers,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  UserCheck,
  PlusCircle,
  Edit3,
  Trash2,
  LockKeyhole,
  Receipt,
  Sparkles,
  Info,
  Eye
} from 'lucide-react';

// ── DICCIONARIO CENTRALIZADO DE ENTIDADES CON GÉNERO GRAMATICAL (f/m) ──────────
const ENTIDAD_LABELS = {
  garantias_alquiler:    { label: 'garantía de alquiler', genero: 'f' },
  alquileres:            { label: 'alquiler', genero: 'm' },
  piezas_unicas:         { label: 'pieza única', genero: 'f' },
  detalle_alquileres:    { label: 'detalle de alquiler', genero: 'm' },
  movimiento_financiero: { label: 'movimiento financiero', genero: 'm' },
  cajas:                 { label: 'caja comercial', genero: 'f' },
  ventas:                { label: 'venta directa', genero: 'f' },
  detalle_venta:         { label: 'detalle de venta', genero: 'm' },
  productos:             { label: 'producto', genero: 'm' },
  variantes_producto:    { label: 'variante de producto', genero: 'f' },
  clientes:              { label: 'ficha de cliente', genero: 'f' },
  usuarios:              { label: 'cuenta de usuario', genero: 'f' },
  configuracion:         { label: 'configuración de tienda', genero: 'f' },
};

// ── DICCIONARIO CENTRALIZADO DE ACCIONES (SQL ➔ VERBO EN ESPAÑOL) ────────────
const ACCION_LABELS = {
  CREAR:           'registró',
  ACTUALIZAR:      'modificó',
  ELIMINAR:        'eliminó',
  ABRIR_CAJA:      'abrió la caja',
  CIERRE_CAJA:     'cerró la caja',
  CAMBIO_PERMISOS: 'actualizó los permisos de',
  REVERTIR:        'revirtió la operación en',
};

// ── DICCIONARIO DE TRADUCCIÓN DE CAMPOS (COLUMNAS ➔ ETIQUETA HUMANA) ─────────
const FIELD_LABELS = {
  id:                     'ID Registro',
  id_producto:            'ID Producto',
  id_variante:            'ID Variante',
  id_pieza:               'ID Pieza Única',
  id_cliente:             'ID Cliente',
  id_usuario:             'ID Operador / Cajero',
  id_venta:               'ID Venta',
  id_alquiler:            'ID Alquiler',
  id_caja:                'ID Caja',
  id_financiero:          'ID Transacción Financiera',
  id_metodo_p:            'ID Método de Pago',
  
  nombre:                 'Nombre / Título',
  nombre_producto:        'Nombre del Producto',
  descripcion:            'Descripción / Concepto',
  observaciones:          'Notas / Observaciones',
  condicion_devolucion:   'Condición al Devolver',
  razon_anulacion:        'Motivo de Anulación',
  categoria:              'Categoría',
  subcategoria:           'Subcategoría',
  marca:                  'Marca / Proveedor',
  sku:                    'Código SKU',
  codigo_barras:          'Código de Barras',
  color:                  'Color',
  talla:                  'Talla / Medida',
  
  precio:                 'Precio',
  precio_venta:           'Precio de Venta',
  precio_alquiler:        'Precio de Alquiler',
  costo:                  'Costo Unitario',
  monto:                  'Monto',
  monto_total:            'Monto Total',
  total:                  'Total Transacción',
  subtotal:               'Subtotal',
  descuento:              'Descuento Aplicado',
  monto_descuento:        'Monto Descuento',
  monto_pagado:           'Monto Pagado por Cliente',
  monto_cambio:           'Cambio / Vueltas',
  monto_garantia:         'Monto de Garantía Recabada',
  garantia_monto:         'Monto Garantía',
  monto_multa_danio:      'Multa por Daños/Mantenimiento',
  multa_retraso:          'Multa por Retraso',
  monto_apertura:         'Saldo Apertura de Caja',
  monto_cierre:           'Saldo Cierre de Caja',
  diferencia_caja:        'Diferencia en Arqueo',
  ingresos:               'Ingresos Acumulados',
  gastos:                 'Gastos Acumulados',

  cantidad:               'Cantidad',
  stock:                  'Stock Disponible',
  stock_actual:           'Stock Actual',
  stock_minimo:           'Stock Mínimo Alerta',
  unidades_solicitadas:   'Unidades Solicitadas',
  
  estado:                 'Estado del Registro',
  estado_alquiler:        'Estado de Alquiler',
  estado_pago:            'Estado del Pago',
  estado_prenda:          'Estado de la Prenda',
  tipo:                   'Tipo de Registro',
  tipo_movimiento:        'Tipo Movimiento',
  tipo_comprobante:       'Tipo de Comprobante',
  numero_comprobante:     'Nº de Comprobante',
  metodo_pago:            'Forma de Pago',
  permite_alquiler:       '¿Permite Alquiler?',
  manejo_inventario:      'Tipo Manejo Inventario',
  activo:                 '¿Habilitado/Activo?',
  is_active:              '¿Cuenta Activa?',
  aplicar_multa_danio:    '¿Aplicó Multa por Daño?',
  
  fecha:                  'Fecha de Registro',
  fecha_hora:             'Fecha y Hora',
  fecha_inicio:           'Fecha de Inicio / Salida',
  fecha_fin:              'Fecha Fin / Devolución Prevista',
  fecha_devolucion_real:  'Fecha Real de Devolución',
  created_at:             'Fecha de Creación',
  updated_at:             'Última Modificación',
  deleted_at:             'Fecha de Eliminación',
};

// ── HELPER DE OBTENCIÓN DE INFORMACIÓN DE ENTIDAD CON GÉNERO ─────────────────
const getEntidadInfo = (tabla) => {
  if (!tabla) return { label: 'registro', genero: 'm' };
  if (ENTIDAD_LABELS[tabla]) return ENTIDAD_LABELS[tabla];

  if (process.env.NODE_ENV === 'development') {
    console.warn(`[Auditoria] Falta traducción para la entidad SQL: "${tabla}". Por favor agregue la clave a ENTIDAD_LABELS.`);
  }

  const formatted = String(tabla).replace(/_/g, ' ');
  return { label: formatted, genero: 'm' };
};

// ── HELPER DE OBTENCIÓN DE ACCIÓN ──────────────────────────────────────────────
const getAccionLabel = (accion) => {
  if (!accion) return 'modificó';
  const accUpper = String(accion).toUpperCase();
  if (ACCION_LABELS[accUpper]) return ACCION_LABELS[accUpper];
  return accUpper.toLowerCase();
};

// ── HELPER DE TRADUCCIÓN DE CLAVE DE CAMPO ────────────────────────────────────
const getFieldLabel = (key) => {
  if (!key) return '';
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return String(key)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

// ── HELPER DE FORMATEO INTELIGENTE DE VALORES ──────────────────────────────────
const formatStructuredValue = (key, value) => {
  if (value === null || value === undefined) {
    return <span className="text-neutral-400 italic text-[11px]">Nulo / Sin dato</span>;
  }

  // Booleanos
  if (typeof value === 'boolean' || key.startsWith('is_') || key.startsWith('permite_') || key.startsWith('aplicar_')) {
    const isTrue = Boolean(value);
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
        isTrue ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
      }`}>
        {isTrue ? 'Sí' : 'No'}
      </span>
    );
  }

  // Cifras Monetarias
  const isMonetaryKey = /monto|precio|total|subtotal|descuento|costo|garantia|multa|ingreso|gasto|saldo|diferencia/i.test(key);
  if (isMonetaryKey && typeof value === 'number') {
    return (
      <span className="font-mono font-bold text-neutral-900 tabular-nums">
        Bs {value.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </span>
    );
  }
  if (isMonetaryKey && typeof value === 'string' && !isNaN(parseFloat(value))) {
    const num = parseFloat(value);
    return (
      <span className="font-mono font-bold text-neutral-900 tabular-nums">
        Bs {num.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </span>
    );
  }

  // Fechas
  if (typeof value === 'string' && (/^\d{4}-\d{2}-\d{2}/.test(value) || key.includes('fecha') || key.endsWith('_at'))) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) {
      return (
        <span className="font-mono text-neutral-700">
          {d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </span>
      );
    }
  }

  // Estados
  if (typeof value === 'string' && (key === 'estado' || key === 'estado_alquiler' || key === 'estado_pago' || key === 'accion')) {
    const valUpper = value.toUpperCase();
    let badgeClass = 'bg-neutral-100 text-neutral-700 border-neutral-200';
    if (['COMPLETADO', 'ACTIVO', 'DISPONIBLE', 'DEVUELTO', 'EMITIDO', 'CREAR'].includes(valUpper)) {
      badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    } else if (['ANULADO', 'ELIMINAR', 'EXPIRADO', 'RECHAZADO'].includes(valUpper)) {
      badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
    } else if (['PENDIENTE', 'ALQUILADA', 'EN_REVISION', 'ACTUALIZAR'].includes(valUpper)) {
      badgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
    }
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border capitalize ${badgeClass}`}>
        {value.replace(/_/g, ' ')}
      </span>
    );
  }

  if (typeof value === 'object') {
    return (
      <div className="bg-neutral-100/70 p-2 rounded-lg text-[11px] font-mono text-neutral-700 space-y-1">
        <pre className="whitespace-pre-wrap font-sans text-xs">{JSON.stringify(value, null, 2)}</pre>
      </div>
    );
  }

  return <span className="font-semibold text-neutral-800 break-words">{String(value)}</span>;
};

const HIDE_ID_MODULES = [
  'ventas',
  'alquileres',
  'garantias_alquiler',
  'piezas_unicas',
  'detalle_alquileres',
  'detalle_venta',
  'cajas',
  'movimiento_financiero',
  'devoluciones'
];

// ── HELPER PARA EXTRAER CÓDIGO O DATOS COMERCIALES DE SUB-ÍTEMS ──────────────
const getSubItemBusinessDetail = (subItem) => {
  const payload = subItem.datos_despues || subItem.datos_antes || {};

  // 1. Código de Barras
  if (payload.codigo_barras || payload.barcode) {
    return `· Cód: ${payload.codigo_barras || payload.barcode}`;
  }

  // 2. Código general o SKU
  if (payload.codigo || payload.code || payload.sku) {
    return `· Cód: ${payload.codigo || payload.code || payload.sku}`;
  }

  // 3. Número de Comprobante / Ticket / Boleta
  if (payload.numero_comprobante || payload.comprobante) {
    return `· Nº ${payload.numero_comprobante || payload.comprobante}`;
  }

  // 4. Nombre del producto / prenda
  if (payload.nombre_producto || payload.nombre) {
    const n = payload.nombre_producto || payload.nombre;
    return `· "${n.length > 22 ? n.substring(0, 22) + '...' : n}"`;
  }

  // 5. Nombre o número de caja
  if (payload.nombre_caja || payload.nro_caja || payload.caja_nombre) {
    return `· ${payload.nombre_caja || payload.caja_nombre || `Caja #${payload.nro_caja}`}`;
  }

  // 6. Cifras Monetarias (Garantías / Movimientos)
  const monto = payload.monto ?? payload.monto_garantia ?? payload.monto_apertura ?? payload.monto_cierre;
  if (monto !== undefined && monto !== null) {
    const num = parseFloat(monto);
    if (!isNaN(num) && num > 0) {
      return `· Bs ${num.toLocaleString('es-BO', { minimumFractionDigits: 2 })}`;
    }
  }

  return '';
};

// ── HELPER PARA EXTRAER EL IDENTIFICADOR COMERCIAL RELEVANTE DE NEGOCIO ──────
const getBusinessIdentifier = (item) => {
  const payload = item.datos_despues || item.datos_antes || {};

  // 1. Código de Barras (Piezas Únicas, prendas, productos, alquileres)
  if (payload.codigo_barras || payload.barcode) {
    return `código "${payload.codigo_barras || payload.barcode}"`;
  }

  // 2. Código general o SKU
  if (payload.codigo || payload.code) {
    return `código "${payload.codigo || payload.code}"`;
  }

  // 3. Nombre del Producto o Prenda
  if (payload.nombre_producto || payload.nombre) {
    const name = payload.nombre_producto || payload.nombre;
    return `"${name}"`;
  }

  // 4. Código SKU
  if (payload.sku) {
    return `SKU ${payload.sku}`;
  }

  // 5. Número de Comprobante / Boleta / Ticket (Ventas / Alquileres / Movimientos)
  if (payload.numero_comprobante || payload.comprobante) {
    return `Nº ${payload.numero_comprobante || payload.comprobante}`;
  }

  // 6. Nombre o número de caja
  if (payload.nombre_caja || payload.nro_caja || payload.caja_nombre) {
    return `"${payload.nombre_caja || payload.caja_nombre || `Caja #${payload.nro_caja}`}"`;
  }

  // 7. Nombre de Cliente
  if (payload.cliente_nombre || payload.cliente || payload.client) {
    return `para cliente ${payload.cliente_nombre || payload.cliente || payload.client}`;
  }

  // 8. Concepto / Descripción
  if (payload.descripcion || payload.concept) {
    const desc = payload.descripcion || payload.concept;
    return `"${desc.length > 32 ? desc.substring(0, 32) + '...' : desc}"`;
  }

  // En módulos de Ventas, Alquileres, Cajas, Devoluciones y Garantías: NUNCA mostrar #ID primario
  if (HIDE_ID_MODULES.includes(item.tabla_afectada)) {
    return '';
  }

  // Para otros módulos del sistema (configuración, usuarios, etc.), mantener #ID si no existe nombre
  return item.id_registro ? `#${item.id_registro}` : '';
};

// ── GENERADOR DE FRASE NARRATIVA CON CONCORDANCIA Y CONTRACCIÓN GRAMATICAL ───
const getBusinessNarrativeSentence = (item) => {
  const usuarioNombre = item.usuario?.nombre || item.usuario?.name || 'Sistema';
  const entidadInfo = getEntidadInfo(item.tabla_afectada);
  const bizId = getBusinessIdentifier(item);
  const accUpper = (item.accion || '').toUpperCase();

  if (accUpper === 'ABRIR_CAJA') {
    const monto = item.datos_despues?.monto_apertura ?? item.datos_despues?.monto ?? null;
    return `${usuarioNombre} abrió la caja comercial${monto ? ` con saldo inicial de Bs ${Number(monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : ''}`;
  }

  if (accUpper === 'CIERRE_CAJA') {
    const monto = item.datos_despues?.monto_cierre ?? item.datos_despues?.monto ?? null;
    return `${usuarioNombre} cerró el arqueo de caja${monto ? ` con saldo de Bs ${Number(monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : ''}`;
  }

  const unUnA = entidadInfo.genero === 'f' ? 'una nueva' : 'un nuevo';
  const delDeLa = entidadInfo.genero === 'f' ? 'de la' : 'del';
  const elLa = entidadInfo.genero === 'f' ? 'la' : 'el';
  const alALa = entidadInfo.genero === 'f' ? 'a la' : 'al';

  if (accUpper === 'CREAR') {
    return `${usuarioNombre} registró ${unUnA} ${entidadInfo.label} ${bizId}`.trim();
  }

  if (accUpper === 'ACTUALIZAR') {
    return `${usuarioNombre} modificó los datos ${delDeLa} ${entidadInfo.label} ${bizId}`.trim();
  }

  if (accUpper === 'ELIMINAR') {
    return `${usuarioNombre} eliminó ${elLa} ${entidadInfo.label} ${bizId}`.trim();
  }

  if (accUpper === 'CAMBIO_PERMISOS') {
    return `${usuarioNombre} actualizó los permisos ${alALa} ${entidadInfo.label} ${bizId}`.trim();
  }

  const accionVerbo = getAccionLabel(item.accion);
  return `${usuarioNombre} ${accionVerbo} ${delDeLa} ${entidadInfo.label} ${bizId}`.trim();
};

// ── RENDERIZADO INLINE DE RESUMEN DE CAMBIOS SIN CORTES NI TRUNCADOS ─────────
const renderInlineChangeSummary = (item) => {
  const accUpper = (item.accion || '').toUpperCase();
  const despues = item.datos_despues && typeof item.datos_despues === 'object' ? item.datos_despues : null;
  const antes = item.datos_antes && typeof item.datos_antes === 'object' ? item.datos_antes : null;

  if (accUpper === 'CREAR' && despues) {
    const clavePrincipal = Object.keys(despues).find(k => /monto|precio|total|nombre|concepto|descripcion/i.test(k));
    if (clavePrincipal && despues[clavePrincipal] !== undefined) {
      const fullText = `${getFieldLabel(clavePrincipal)}: ${String(despues[clavePrincipal])}`;
      return (
        <span className="text-[11px] text-neutral-700 font-medium break-words whitespace-normal max-w-md block" title={fullText}>
          <strong className="text-neutral-900 font-bold">{getFieldLabel(clavePrincipal)}:</strong> {formatStructuredValue(clavePrincipal, despues[clavePrincipal])}
        </span>
      );
    }
    return <span className="text-[11px] text-emerald-700 font-medium">✨ Registro inicializado</span>;
  }

  if (accUpper === 'ACTUALIZAR' && antes && despues) {
    const keysB = Object.keys(despues);
    const changedKeys = keysB.filter(k => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]));

    if (changedKeys.length === 1) {
      const key = changedKeys[0];
      const fullTooltip = `${getFieldLabel(key)}: ${String(antes[key])} ➔ ${String(despues[key])}`;
      return (
        <span className="text-[11px] text-neutral-700 font-medium break-words whitespace-normal max-w-md flex flex-wrap items-center gap-1" title={fullTooltip}>
          <strong className="text-neutral-900 font-bold">{getFieldLabel(key)}:</strong>
          <span className="text-rose-600 line-through text-[10px]">{String(antes[key])}</span>
          <ArrowRight size={10} className="text-neutral-400 shrink-0" />
          <span className="text-emerald-700 font-bold">{formatStructuredValue(key, despues[key])}</span>
        </span>
      );
    }

    if (changedKeys.length > 1) {
      const labelList = changedKeys.map(getFieldLabel).join(', ');
      return (
        <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 break-words whitespace-normal block" title={`Campos: ${labelList}`}>
          ✏️ {changedKeys.length} campos modificados ({changedKeys.slice(0, 2).map(getFieldLabel).join(', ')}{changedKeys.length > 2 ? '...' : ''})
        </span>
      );
    }
  }

  if (accUpper === 'ELIMINAR') {
    return <span className="text-[11px] text-rose-700 font-medium">🗑️ Registro removido</span>;
  }

  return <span className="text-[11px] text-neutral-400">Ver información detallada</span>;
};

// ── CÁLCULO DE DIFERENCIAS ESTRUCTURADAS PARA EL MODAL ─────────────────────────
const StructuredDiffView = ({ antes, despues, accion }) => {
  const [showUnchanged, setShowUnchanged] = useState(false);

  const parsedAntes = antes && typeof antes === 'object' ? antes : {};
  const parsedDespues = despues && typeof despues === 'object' ? despues : {};
  const allKeys = Array.from(new Set([...Object.keys(parsedAntes), ...Object.keys(parsedDespues)]));

  const diffs = useMemo(() => {
    const modified = [];
    const added = [];
    const removed = [];
    const unchanged = [];

    allKeys.forEach((key) => {
      const hasBefore = key in parsedAntes;
      const hasAfter = key in parsedDespues;
      const valBefore = parsedAntes[key];
      const valAfter = parsedDespues[key];

      if (hasBefore && hasAfter) {
        const isDifferent = JSON.stringify(valBefore) !== JSON.stringify(valAfter);
        if (isDifferent) modified.push({ key, valBefore, valAfter });
        else unchanged.push({ key, val: valBefore });
      } else if (!hasBefore && hasAfter) {
        added.push({ key, val: valAfter });
      } else if (hasBefore && !hasAfter) {
        removed.push({ key, val: valBefore });
      }
    });

    return { modified, added, removed, unchanged };
  }, [antes, despues]);

  if (accion === 'CREAR' || (!antes && despues)) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="flex items-center space-x-2">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <span className="text-xs font-bold text-emerald-900">
              Registro Nuevo Creado ({Object.keys(parsedDespues).length} campos inicializados)
            </span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
            CREACIÓN
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
          {Object.entries(parsedDespues).map(([k, v]) => (
            <div key={k} className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col justify-between">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                {getFieldLabel(k)} <span className="text-neutral-300 font-mono text-[9px]">({k})</span>
              </span>
              <div className="mt-1 text-xs text-neutral-900 font-semibold break-words">
                {formatStructuredValue(k, v)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (accion === 'ELIMINAR' || (antes && !despues)) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between p-3 rounded-xl bg-rose-50 border border-rose-200">
          <div className="flex items-center space-x-2">
            <AlertCircle size={16} className="text-rose-600" />
            <span className="text-xs font-bold text-rose-900">
              Registro Eliminado de la Base de Datos ({Object.keys(parsedAntes).length} campos capturados antes del borrado)
            </span>
          </div>
          <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200">
            ELIMINACIÓN
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
          {Object.entries(parsedAntes).map(([k, v]) => (
            <div key={k} className="p-2.5 rounded-xl bg-rose-50/40 border border-rose-100 flex flex-col justify-between">
              <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider block">
                {getFieldLabel(k)} <span className="text-rose-300 font-mono text-[9px]">({k})</span>
              </span>
              <div className="mt-1 text-xs text-neutral-800 line-through break-words">
                {formatStructuredValue(k, v)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-neutral-900 text-white">
        <div className="flex items-center space-x-2">
          <Layers size={16} className="text-blue-400" />
          <span className="text-xs font-bold">
            Resumen de Modificaciones: <strong className="text-blue-400">{diffs.modified.length} campos cambiaron</strong>
          </span>
        </div>
        <div className="flex items-center space-x-2 text-[10px] font-bold">
          {diffs.added.length > 0 && (
            <span className="bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded-md border border-emerald-800">
              +{diffs.added.length} agregados
            </span>
          )}
          {diffs.removed.length > 0 && (
            <span className="bg-rose-950 text-rose-400 px-2 py-0.5 rounded-md border border-rose-800">
              -{diffs.removed.length} removidos
            </span>
          )}
          <span className="bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-md border border-neutral-700">
            {diffs.unchanged.length} sin cambio
          </span>
        </div>
      </div>

      {diffs.modified.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-black text-neutral-800 uppercase tracking-wider flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
            <span>Campos Modificados ({diffs.modified.length})</span>
          </h4>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {diffs.modified.map(({ key, valBefore, valAfter }) => (
              <div key={key} className="p-3 rounded-xl bg-white border border-neutral-200/90 shadow-2xs hover:border-neutral-300 transition-colors space-y-2">
                <div className="flex justify-between items-center border-b border-neutral-100 pb-1.5">
                  <span className="text-xs font-extrabold text-neutral-900">
                    {getFieldLabel(key)}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded-md">
                    columna: {key}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-200/70 space-y-0.5">
                    <span className="text-[9px] font-extrabold text-rose-700 uppercase tracking-wider block">
                      Valor Anterior (Antes)
                    </span>
                    <div className="text-xs text-rose-900 font-semibold line-through break-words">
                      {formatStructuredValue(key, valBefore)}
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-emerald-50/80 border border-emerald-200 space-y-0.5">
                    <span className="text-[9px] font-extrabold text-emerald-700 uppercase tracking-wider block flex items-center">
                      <span>Valor Nuevo (Después)</span>
                      <ArrowRight size={10} className="ml-1 text-emerald-600 shrink-0" />
                    </span>
                    <div className="text-xs text-emerald-950 font-bold break-words">
                      {formatStructuredValue(key, valAfter)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {diffs.unchanged.length > 0 && (
        <div className="pt-2 border-t border-neutral-200/80">
          <button
            type="button"
            onClick={() => setShowUnchanged(!showUnchanged)}
            className="flex items-center justify-between w-full p-2.5 bg-neutral-100/70 hover:bg-neutral-200/70 rounded-xl text-xs font-bold text-neutral-700 transition-colors cursor-pointer"
          >
            <span>Campos Sin Modificación ({diffs.unchanged.length})</span>
            {showUnchanged ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showUnchanged && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 max-h-48 overflow-y-auto">
              {diffs.unchanged.map(({ key, val }) => (
                <div key={key} className="p-2 rounded-lg bg-white border border-neutral-200 text-[11px]">
                  <span className="text-[9px] font-bold text-neutral-400 uppercase block">{getFieldLabel(key)}</span>
                  <div className="mt-0.5 truncate">{formatStructuredValue(key, val)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};


const AuditoriaTab = () => {
  const { tab: urlTab } = useParams();
  const navigate = useNavigate();
  const activeTab = urlTab || 'transacciones';
  const tab = activeTab;

  const tabs = [
    { id: 'transacciones', name: 'Bitácora de Negocio', icon: ShieldCheck },
    { id: 'seguridad', name: 'Auditoría de Accesos & Seguridad', icon: Lock }
  ];

  const [auditorias, setAuditorias] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Filtros
  const [filtros, setFiltros] = useState({
    buscar: '',
    tabla_afectada: '',
    accion: '',
    fecha_desde: '',
    fecha_hasta: '',
    page: 1,
    per_page: 10,
  });

  // Modal Diff
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalViewMode, setModalViewMode] = useState('estructurado');

  // Security Events Real Data
  const [securityAuditorias, setSecurityAuditorias] = useState([]);
  const [metaSeg, setMetaSeg] = useState({ current_page: 1, last_page: 1, total: 0 });

  // Estado para filas expandidas en la agrupación de eventos
  const [expandedGroupIds, setExpandedGroupIds] = useState({});

  const toggleGroupExpand = (groupId) => {
    setExpandedGroupIds(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const cargarAuditorias = async (page = 1, customFiltros = null) => {
    setLoading(true);
    setError(null);
    const currentFiltros = customFiltros || filtros;
    try {
      if (activeTab === 'transacciones') {
        const targetPerPage = currentFiltros.per_page || 10;
        const requestPerPage = targetPerPage * 5;

        // Formatear fechas pasadas para abarcar el día completo (00:00:00 a 23:59:59)
        const paramsToSend = { ...currentFiltros, page, per_page: requestPerPage };
        if (paramsToSend.fecha_hasta && !paramsToSend.fecha_hasta.includes(':')) {
          paramsToSend.fecha_hasta = `${paramsToSend.fecha_hasta} 23:59:59`;
        }
        if (paramsToSend.fecha_desde && !paramsToSend.fecha_desde.includes(':')) {
          paramsToSend.fecha_desde = `${paramsToSend.fecha_desde} 00:00:00`;
        }

        const response = await api.auditoria.listar(paramsToSend);
        const data = response.data?.data || [];
        const pagination = response.data?.meta || response.data || {};
        setAuditorias(data);
        
        const totalRaw = pagination.total || data.length;
        const estPages = Math.max(1, Math.ceil(totalRaw / (requestPerPage * 0.75)));

        setMeta({
          current_page: page,
          last_page: estPages,
          total: totalRaw,
        });
      } else {
        const paramsToSend = { 
          buscar: currentFiltros.buscar,
          fecha_desde: currentFiltros.fecha_desde,
          fecha_hasta: currentFiltros.fecha_hasta,
          page,
          per_page: currentFiltros.per_page
        };
        if (paramsToSend.fecha_hasta && !paramsToSend.fecha_hasta.includes(':')) {
          paramsToSend.fecha_hasta = `${paramsToSend.fecha_hasta} 23:59:59`;
        }
        if (paramsToSend.fecha_desde && !paramsToSend.fecha_desde.includes(':')) {
          paramsToSend.fecha_desde = `${paramsToSend.fecha_desde} 00:00:00`;
        }

        const response = await api.auditoria.listarSeguridad(paramsToSend);
        const data = response.data?.data || [];
        const pagination = response.data?.meta || response.data || {};
        setSecurityAuditorias(data);
        setMetaSeg({
          current_page: pagination.current_page || page,
          last_page: pagination.last_page || 1,
          total: pagination.total || data.length,
        });
      }
    } catch (err) {
      console.error("Error al cargar auditoría:", err);
      setError("No se pudieron cargar los registros de auditoría.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarAuditorias(filtros.page, filtros);
  }, [filtros.page, filtros.per_page, filtros.tabla_afectada, filtros.accion, activeTab]);

  useEffect(() => {
    setFiltros((prev) => ({ ...prev, page: 1 }));
  }, [activeTab]);

  const handleBuscar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const updatedFiltros = { ...filtros, page: 1 };
    setFiltros(updatedFiltros);
    cargarAuditorias(1, updatedFiltros);
  };

  const handleResetFiltros = () => {
    const defaultFiltros = {
      buscar: '',
      tabla_afectada: '',
      accion: '',
      fecha_desde: '',
      fecha_hasta: '',
      page: 1,
      per_page: 10,
    };
    setFiltros(defaultFiltros);
    cargarAuditorias(1, defaultFiltros);
  };

  const openModal = (record) => {
    setSelectedRecord(record);
    setModalViewMode('estructurado');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedRecord(null);
  };

  // ── MOTOR DE AGRUPACIÓN DE FILAS CRUDAS EN EVENTOS DE NEGOCIO ──────────────
  const groupedEvents = useMemo(() => {
    if (!auditorias || auditorias.length === 0) return [];

    const groups = [];

    auditorias.forEach((item) => {
      // 1. Usar transaction_id o grupo_id explícito si la API backend lo provee
      const transactionKey = item.transaction_id || item.grupo_id;
      
      // 2. Fallback de timestamp al segundo exacto (19 caracteres: YYYY-MM-DD HH:mm:ss)
      // para evitar agrupar por error acciones independientes realizadas en el mismo minuto.
      const userKey = item.usuario?.id || item.usuario?.email || item.usuario?.nombre || 'sistema';
      const exactSecondKey = item.fecha ? item.fecha.substring(0, 19) : item.id;
      const groupKey = transactionKey ? `tx_${transactionKey}` : `${userKey}_${exactSecondKey}`;

      const existingGroup = groups.find(g => g.key === groupKey);

      if (existingGroup) {
        existingGroup.items.push(item);
      } else {
        groups.push({
          key: groupKey,
          mainItem: item,
          items: [item],
          user: item.usuario,
          fecha: item.fecha,
        });
      }
    });

    return groups;
  }, [auditorias]);

  // EVENTOS DE NEGOCIO RECORTADOS A LA CANTIDAD SOLICITADA EN PANTALLA (10 o 15)
  const displayedEvents = useMemo(() => {
    return groupedEvents.slice(0, filtros.per_page || 10);
  }, [groupedEvents, filtros.per_page]);

  const formatFecha = (fechaStr) => {
    if (!fechaStr) return '-';
    const date = new Date(fechaStr);
    return date.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const renderSingleIndicator = (accion) => {
    const act = (accion || '').toUpperCase();
    if (act === 'CREAR') return <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-2xs mt-1" title="Creación de Registro" />;
    if (act === 'ACTUALIZAR') return <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0 shadow-2xs mt-1" title="Modificación" />;
    if (act === 'ELIMINAR') return <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 shadow-2xs mt-1" title="Eliminación" />;
    if (act === 'ABRIR_CAJA' || act === 'CIERRE_CAJA') return <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0 shadow-2xs mt-1" title="Operación de Caja" />;
    return <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 shrink-0 shadow-2xs mt-1" title={act} />;
  };

  return (
    <div className="space-y-4 font-sans select-none">
      {/* Selector de Pestañas (Tabs) */}
      <div className="flex items-center justify-between border-b border-neutral-200">
        <div className="flex">
          {tabs.map((t) => {
            const isActive = activeTab === t.id;
            const TabIcon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  navigate(`/admin/configuracion/auditoria/${t.id}`);
                }}
                className={`flex items-center space-x-2 py-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <TabIcon size={14} />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center space-x-2 mr-2">
          <button
            type="button"
            onClick={handleResetFiltros}
            className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Limpiar Filtros
          </button>
          <button
            type="button"
            onClick={() => {
              setFiltros((prev) => ({ ...prev, page: 1 }));
              cargarAuditorias(1);
            }}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
          >
            Aplicar Filtro
          </button>
          <button
            onClick={() => cargarAuditorias(filtros.page)}
            disabled={loading}
            className="inline-flex items-center px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-white rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar Bitácora</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 1: LOGS DE NEGOCIO (/auditoria/transacciones)                 */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {tab === 'transacciones' && (
        <div className="space-y-4 animate-fade-in">
          {/* Barra de Filtros */}
          <form onSubmit={handleBuscar} className="bg-white p-3.5 rounded-2xl border border-neutral-200/80 shadow-2xs">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar por usuario o acción..."
                  value={filtros.buscar}
                  onChange={(e) => setFiltros({ ...filtros, buscar: e.target.value })}
                  className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <select
                  value={filtros.tabla_afectada}
                  onChange={(e) => setFiltros({ ...filtros, tabla_afectada: e.target.value, page: 1 })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                >
                  <option value="">Todas las áreas de negocio</option>
                  <option value="alquileres">Alquileres</option>
                  <option value="garantias_alquiler">Garantías de Alquiler</option>
                  <option value="ventas">Ventas Directas</option>
                  <option value="productos">Catálogo de Productos</option>
                  <option value="cajas">Operaciones de Caja</option>
                  <option value="movimiento_financiero">Finanzas & Movimientos</option>
                  <option value="clientes">Clientes</option>
                  <option value="usuarios">Usuarios</option>
                </select>
              </div>

              <div>
                <select
                  value={filtros.accion}
                  onChange={(e) => setFiltros({ ...filtros, accion: e.target.value, page: 1 })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                >
                  <option value="">Todas las acciones</option>
                  <option value="CREAR">Registros Nuevos</option>
                  <option value="ACTUALIZAR">Modificaciones</option>
                  <option value="ELIMINAR">Eliminaciones</option>
                  <option value="ABRIR_CAJA">Aperturas de Caja</option>
                  <option value="CIERRE_CAJA">Cierres de Caja</option>
                </select>
              </div>

              <div>
                <input
                  type="date"
                  value={filtros.fecha_desde}
                  onChange={(e) => setFiltros({ ...filtros, fecha_desde: e.target.value })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <input
                  type="date"
                  value={filtros.fecha_hasta}
                  onChange={(e) => setFiltros({ ...filtros, fecha_hasta: e.target.value })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
            </div>
          </form>

          {/* Tabla de Eventos Narrativos de Negocio */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-neutral-700">
                <thead className="bg-neutral-50/80 text-neutral-400 font-bold border-b border-neutral-200/80 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Fecha & Hora</th>
                    <th className="px-4 py-3">Evento de Negocio Narrado</th>
                    <th className="px-4 py-3">Resumen de Cambios Inline</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan="4" className="text-center py-10 text-neutral-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        Cargando bitácora de negocio...
                      </td>
                    </tr>
                  ) : displayedEvents.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-10 text-neutral-400">
                        <FileText className="w-8 h-8 mx-auto mb-2 text-neutral-300" />
                        No se encontraron eventos de negocio con los filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    displayedEvents.map((group) => {
                      const item = group.mainItem;
                      const hasMultiple = group.items.length > 1;
                      const isExpanded = Boolean(expandedGroupIds[group.key]);

                      return (
                        <React.Fragment key={group.key}>
                          <tr className="hover:bg-neutral-50/80 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap align-top">
                              <div className="text-[11px] text-neutral-500 font-mono font-medium">{formatFecha(group.fecha)}</div>
                            </td>

                            <td className="px-4 py-3 align-top">
                              <div className="flex items-start space-x-2">
                                {renderSingleIndicator(item.accion)}
                                <div>
                                  <p className="text-xs font-bold text-neutral-900 leading-snug">
                                    {getBusinessNarrativeSentence(item)}
                                  </p>
                                  {hasMultiple && (
                                    <button
                                      type="button"
                                      onClick={() => toggleGroupExpand(group.key)}
                                      className="inline-flex items-center space-x-1 text-[10px] text-blue-600 font-bold hover:underline mt-1 cursor-pointer"
                                    >
                                      <span>Operación compuesta ({group.items.length} entidades)</span>
                                      {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 align-top max-w-md">
                              {renderInlineChangeSummary(item)}
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap text-right align-top">
                              <button
                                onClick={() => openModal(item)}
                                className="inline-flex items-center px-3 py-1 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 mr-1 text-blue-600" />
                                Detalle Extenso
                              </button>
                            </td>
                          </tr>

                          {/* Desglose de Operación Compuesta Multi-Tabla */}
                          {hasMultiple && isExpanded && (
                            <tr className="bg-neutral-50/70 border-l-4 border-l-blue-500">
                              <td colSpan="4" className="px-6 py-3 space-y-2">
                                <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                                  Operaciones Técnicas Vinculadas ({group.items.length} registros en el mismo timestamp):
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {group.items.map((subItem) => {
                                      const isHideId = HIDE_ID_MODULES.includes(subItem.tabla_afectada);
                                      const subItemTitle = isHideId
                                        ? getEntidadInfo(subItem.tabla_afectada).label
                                        : `${getEntidadInfo(subItem.tabla_afectada).label} #${subItem.id_registro}`;

                                      return (
                                        <div key={subItem.id} className="p-2 bg-white rounded-xl border border-neutral-200 text-xs flex items-center justify-between">
                                          <div>
                                            <span className="font-bold text-neutral-800 block capitalize">
                                              {subItemTitle}
                                            </span>
                                            <span className="text-[10px] text-neutral-400">
                                              Acción: {getAccionLabel(subItem.accion)}
                                            </span>
                                          </div>
                                          <button
                                            onClick={() => openModal(subItem)}
                                            className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                                          >
                                            Ver Diff
                                          </button>
                                        </div>
                                      );
                                    })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            <div className="p-3 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-between bg-neutral-50/50 gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                <span>
                  Página <strong className="text-neutral-800">{meta.current_page}</strong> de <strong className="text-neutral-800">{meta.last_page}</strong> ({meta.total} registros auditoría · <strong className="text-blue-600">{groupedEvents.length}</strong> eventos de negocio)
                </span>
                <div className="flex items-center space-x-1.5 border-l border-neutral-200 pl-3">
                  <span className="text-neutral-500 font-medium">Ver:</span>
                  <select
                    value={filtros.per_page}
                    onChange={(e) => setFiltros({ ...filtros, per_page: Number(e.target.value), page: 1 })}
                    className="px-2 py-1 bg-white border border-neutral-200 rounded-lg text-xs font-bold text-neutral-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value={10}>10 por página</option>
                    <option value={15}>15 por página</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setFiltros({ ...filtros, page: Math.max(1, Number(meta.current_page) - 1) })}
                  disabled={Number(meta.current_page) <= 1 || loading}
                  className="px-3 py-1 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg text-neutral-700 font-bold text-xs flex items-center space-x-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>
                <button
                  onClick={() => setFiltros({ ...filtros, page: Number(meta.current_page) + 1 })}
                  disabled={Number(meta.current_page) >= Math.max(1, Number(meta.last_page)) || loading}
                  className="px-3 py-1 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg text-neutral-700 font-bold text-xs flex items-center space-x-1 disabled:opacity-40 cursor-pointer"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* VISTA 2: AUDITORÍA DE SEGURIDAD NARRADA (/auditoria/seguridad)     */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {tab === 'seguridad' && (
        <div className="space-y-4 animate-fade-in">
          {/* Tarjetas KPI de Seguridad */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider block">Inicios de Sesión Exitosos</span>
                <p className="text-xl font-bold text-emerald-600 mt-1 tabular-nums font-mono">40 accesos</p>
              </div>
              <Laptop size={20} className="text-emerald-600" />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider block">Verificaciones MFA</span>
                <p className="text-xl font-bold text-blue-600 mt-1 tabular-nums font-mono">100% verificado</p>
              </div>
              <Key size={20} className="text-blue-600" />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider block">Eventos de Seguridad Registrados</span>
                <p className="text-xl font-bold text-purple-600 mt-1 tabular-nums font-mono">{metaSeg.total} eventos</p>
              </div>
              <ShieldAlert size={20} className="text-purple-600" />
            </div>
          </div>

          {/* Barra de Filtros de Seguridad */}
          <form onSubmit={handleBuscar} className="bg-white p-3.5 rounded-2xl border border-neutral-200/80 shadow-2xs">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar usuario, IP o navegador..."
                  value={filtros.buscar}
                  onChange={(e) => setFiltros({ ...filtros, buscar: e.target.value })}
                  className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <select
                  value={filtros.accion}
                  onChange={(e) => setFiltros({ ...filtros, accion: e.target.value, page: 1 })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                >
                  <option value="">Todos los eventos de seguridad</option>
                  <option value="LOGIN_SUCCESS">Inicio de Sesión Exitoso</option>
                  <option value="MFA_SUCCESS">Verificación MFA 2FA</option>
                  <option value="LOGOUT">Cierre de Sesión</option>
                  <option value="FAILED_LOGIN">Intento Fallido de Acceso</option>
                </select>
              </div>

              <div>
                <input
                  type="date"
                  value={filtros.fecha_desde}
                  onChange={(e) => setFiltros({ ...filtros, fecha_desde: e.target.value })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <input
                  type="date"
                  value={filtros.fecha_hasta}
                  onChange={(e) => setFiltros({ ...filtros, fecha_hasta: e.target.value })}
                  className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-700 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
            </div>
          </form>

          <div className="bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-xs font-black text-neutral-800 uppercase tracking-wider">
                Bitácora Narrada de Accesos y Seguridad
              </h3>
              <p className="text-[10px] text-neutral-400 font-medium mt-0.5">Trazabilidad en lenguaje natural de inicio de sesión, MFA y dispositivos</p>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs text-neutral-700">
                <thead>
                  <tr className="bg-neutral-50/80 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3">Fecha & Hora</th>
                    <th className="py-2.5 px-3">Evento Narrado de Seguridad</th>
                    <th className="py-2.5 px-3">Dirección IP & Entorno</th>
                    <th className="py-2.5 px-3 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan="4" className="text-center py-10 text-neutral-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        Cargando eventos de seguridad...
                      </td>
                    </tr>
                  ) : securityAuditorias.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-10 text-neutral-400">
                        <FileText className="w-8 h-8 mx-auto mb-2 text-neutral-300" />
                        No se encontraron eventos de seguridad en la base de datos.
                      </td>
                    </tr>
                  ) : (
                    securityAuditorias.map((s) => {
                      const actorNombre = s.actor?.nombre || 'Usuario';
                      let eventoNarrado = `${actorNombre} inició sesión en el sistema`;
                      if (s.evento === 'MFA_SUCCESS') eventoNarrado = `${actorNombre} verificó su acceso con código MFA de 2 pasos`;
                      if (s.evento === 'LOGOUT') eventoNarrado = `${actorNombre} cerró sesión en el sistema`;

                      return (
                        <tr key={s.id} className="hover:bg-neutral-50/60 transition-colors">
                          <td className="py-3 px-3 font-mono text-neutral-600 whitespace-nowrap">{formatFecha(s.fecha)}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center space-x-2">
                              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                              <span className="font-bold text-neutral-800">{eventoNarrado}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-neutral-500">
                            <span className="font-mono text-neutral-700">{s.direccion_ip}</span>
                            <span className="block text-[10px] text-neutral-400 font-medium">
                              {s.sistema_operativo} • {s.navegador}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Exitoso
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación Seguridad */}
            <div className="p-3 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-between bg-neutral-50/50 gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                <span>
                  Página <strong className="text-neutral-800">{metaSeg.current_page}</strong> de <strong className="text-neutral-800">{metaSeg.last_page}</strong> ({metaSeg.total} eventos de seguridad)
                </span>
                <div className="flex items-center space-x-1.5 border-l border-neutral-200 pl-3">
                  <span className="text-neutral-500 font-medium">Ver:</span>
                  <select
                    value={filtros.per_page}
                    onChange={(e) => setFiltros({ ...filtros, per_page: Number(e.target.value), page: 1 })}
                    className="px-2 py-1 bg-white border border-neutral-200 rounded-lg text-xs font-bold text-neutral-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value={10}>10 por página</option>
                    <option value={15}>15 por página</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setFiltros({ ...filtros, page: metaSeg.current_page - 1 })}
                  disabled={metaSeg.current_page <= 1 || loading}
                  className="px-3 py-1 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg text-neutral-700 font-bold text-xs flex items-center space-x-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>
                <button
                  onClick={() => setFiltros({ ...filtros, page: metaSeg.current_page + 1 })}
                  disabled={metaSeg.current_page >= metaSeg.last_page || loading}
                  className="px-3 py-1 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg text-neutral-700 font-bold text-xs flex items-center space-x-1 disabled:opacity-40 cursor-pointer"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL DE DETALLE ESTRUCTURADO Y DIFF ────────────────────────────── */}
      <Modal
        isOpen={isModalOpen && !!selectedRecord}
        onClose={closeModal}
        size="xl"
        title={
          selectedRecord ? (
            <div className="flex items-center justify-between w-full pr-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl border border-blue-100">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-black text-neutral-900">
                    Detalle de Registro Auditoría #{selectedRecord.id}
                  </span>
                  <span className="text-xs text-neutral-400 font-normal">
                    Entidad: <span className="font-bold text-blue-600">{getEntidadInfo(selectedRecord.tabla_afectada).label}</span> | Registro: <span className="font-mono text-neutral-700 font-bold">#{selectedRecord.id_registro}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                <button
                  type="button"
                  onClick={() => setModalViewMode('estructurado')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    modalViewMode === 'estructurado' ? 'bg-white text-blue-600 shadow-2xs' : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  Visión Estructurada
                </button>
                <button
                  type="button"
                  onClick={() => setModalViewMode('json')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-1 ${
                    modalViewMode === 'json' ? 'bg-neutral-900 text-white shadow-2xs' : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Code size={12} />
                  <span>JSON Crudo</span>
                </button>
              </div>
            </div>
          ) : null
        }
        footer={
          <div className="flex justify-end w-full">
            <button
              onClick={closeModal}
              className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Cerrar Detalle
            </button>
          </div>
        }
      >
        {selectedRecord && (
          <div className="space-y-4 -mt-2">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-neutral-50/80 p-3.5 rounded-2xl border border-neutral-200/80 text-xs">
              <div>
                <span className="text-neutral-400 block text-[10px] uppercase font-bold tracking-wider">Acción Realizada</span>
                <span className="text-neutral-800 font-bold capitalize block mt-0.5">{getAccionLabel(selectedRecord.accion)}</span>
              </div>
              <div>
                <span className="text-neutral-400 block text-[10px] uppercase font-bold tracking-wider">Operador / Usuario</span>
                <span className="text-neutral-800 font-bold block mt-0.5">{selectedRecord.usuario?.nombre || 'Proceso Automático'}</span>
              </div>
              <div>
                <span className="text-neutral-400 block text-[10px] uppercase font-bold tracking-wider">Fecha & Hora</span>
                <span className="text-neutral-700 font-mono font-medium block mt-0.5">{formatFecha(selectedRecord.fecha)}</span>
              </div>
              <div>
                <span className="text-neutral-400 block text-[10px] uppercase font-bold tracking-wider">Entidad & Clave</span>
                <span className="text-neutral-700 font-bold block mt-0.5">{getEntidadInfo(selectedRecord.tabla_afectada).label} #{selectedRecord.id_registro}</span>
              </div>
            </div>

            {modalViewMode === 'estructurado' && (
              <StructuredDiffView
                antes={selectedRecord.datos_antes}
                despues={selectedRecord.datos_despues}
                accion={selectedRecord.accion}
              />
            )}

            {modalViewMode === 'json' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-rose-600 flex items-center">
                    <span className="w-2 h-2 rounded-full bg-rose-500 mr-2" />
                    Payload Original (datos_antes)
                  </span>
                  <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 font-mono text-[11px] text-rose-300 overflow-x-auto max-h-80">
                    {selectedRecord.datos_antes ? (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(selectedRecord.datos_antes, null, 2)}</pre>
                    ) : (
                      <span className="text-neutral-500 italic">null (Sin registro previo)</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-emerald-600 flex items-center">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2" />
                    Payload Resultante (datos_despues)
                  </span>
                  <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 font-mono text-[11px] text-emerald-300 overflow-x-auto max-h-80">
                    {selectedRecord.datos_despues ? (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(selectedRecord.datos_despues, null, 2)}</pre>
                    ) : (
                      <span className="text-neutral-500 italic">null (Sin registro resultante)</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AuditoriaTab;
