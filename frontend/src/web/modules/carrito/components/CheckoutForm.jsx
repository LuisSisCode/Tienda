import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCode, Banknote, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';
import { formatearBs } from '@/web/lib/catalogo';
import { linkPedidoWhatsApp } from '@/web/lib/whatsapp';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

/** Ciudades / capitales de Bolivia para el selector de envío */
const CIUDADES_BOLIVIA = [
  { value: '', label: 'Selecciona ciudad / departamento…' },
  { value: 'La Paz', label: 'La Paz' },
  { value: 'El Alto', label: 'El Alto' },
  { value: 'Santa Cruz de la Sierra', label: 'Santa Cruz de la Sierra' },
  { value: 'Cochabamba', label: 'Cochabamba' },
  { value: 'Oruro', label: 'Oruro' },
  { value: 'Sucre', label: 'Sucre' },
  { value: 'Potosí', label: 'Potosí' },
  { value: 'Tarija', label: 'Tarija' },
  { value: 'Trinidad', label: 'Trinidad' },
  { value: 'Cobija', label: 'Cobija' },
  { value: 'Otra ciudad', label: 'Otra ciudad…' },
];

/**
 * Formulario de Checkout y Datos del Pedido para Gianna Moda.
 * - Lugar de envío estructurado: ciudad (select) + zona (texto libre) + dirección (textarea).
 * - Valida los datos y navega a /pedido-confirmado para el resumen y confirmación.
 */
export default function CheckoutForm({
  items = [],
  total = 0,
}) {
  const navigate = useNavigate();
  const { telefono: telefonoConfig, ciudad: ciudadConfig } = useConfiguracion();
  const telefonoGianna = telefonoConfig || '59178328419';

  // Si el sistema tiene configurada la ciudad de la tienda y existe en nuestra lista,
  // la preseleccionamos; de lo contrario, el usuario la elige manualmente.
  const ciudadDefecto = (() => {
    if (!ciudadConfig) return '';
    const existe = CIUDADES_BOLIVIA.some(
      (op) => op.value !== '' && op.value.toLowerCase() === ciudadConfig.toLowerCase()
    );
    return existe ? ciudadConfig : 'Otra ciudad';
  })();

  const [formulario, setFormulario] = useState({
    nombre: '',
    telefono: '',
    correo: '',
    ciudad: ciudadDefecto,
    zona: '',
    direccion: '',
    metodoPago: 'efectivo',
  });

  const [errores, setErrores] = useState({});

  const manejarCambio = (campo, valor) => {
    setFormulario((prev) => ({ ...prev, [campo]: valor }));
    if (errores[campo]) {
      setErrores((prev) => ({ ...prev, [campo]: null }));
    }
  };

  const validarFormulario = () => {
    const nuevosErrores = {};

    if (!formulario.nombre.trim()) {
      nuevosErrores.nombre = 'Ingresa tu nombre completo';
    }

    const telLimpio = formulario.telefono.replace(/\D/g, '');
    if (!formulario.telefono.trim()) {
      nuevosErrores.telefono = 'Ingresa tu número de teléfono / WhatsApp';
    } else if (telLimpio.length < 7) {
      nuevosErrores.telefono = 'Ingresa un número de contacto válido';
    }

    if (formulario.correo.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formulario.correo.trim())) {
        nuevosErrores.correo = 'El formato de correo no es válido';
      }
    }

    if (!formulario.ciudad) {
      nuevosErrores.ciudad = 'Selecciona la ciudad o departamento de entrega';
    }

    if (!formulario.direccion.trim()) {
      nuevosErrores.direccion = 'Ingresa la dirección o referencias de entrega';
    }

    if (!formulario.metodoPago) {
      nuevosErrores.metodoPago = 'Selecciona un método de pago';
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const manejarFinalizarPedido = (e) => {
    e.preventDefault();

    if (!validarFormulario() || items.length === 0) return;

    const codigoPedido = `GIA-${Date.now().toString().slice(-6)}`;

    // Destino compuesto para el mensaje de WhatsApp (retrocompatible con whatsapp.js)
    const partesCiudad = [formulario.ciudad];
    if (formulario.zona.trim()) partesCiudad.push(formulario.zona.trim());
    const destinoTexto = [partesCiudad.join(', '), formulario.direccion.trim()]
      .filter(Boolean)
      .join(' — ');

    const datosPedido = {
      codigo: codigoPedido,
      cliente: {
        nombre: formulario.nombre.trim(),
        telefono: formulario.telefono.trim(),
        correo: formulario.correo.trim(),
        // Campos estructurados (para PedidoConfirmadoPage)
        ciudad: formulario.ciudad,
        zona: formulario.zona.trim(),
        direccion: formulario.direccion.trim(),
        // Campo compuesto (para whatsapp.js — retrocompatible)
        destino: destinoTexto,
        metodoPago: formulario.metodoPago,
      },
      items,
      subtotal: total,
    };

    const urlWa = linkPedidoWhatsApp(telefonoGianna, datosPedido);

    navigate('/pedido-confirmado', {
      replace: true,
      state: { pedido: { ...datosPedido, urlWa } },
    });
  };

  const deshabilitado = items.length === 0;

  // Clases reutilizables
  const inputBase =
    'w-full rounded-xl border py-3 px-3.5 text-sm text-charcoal placeholder:text-muted transition-colors focus:outline-none focus:ring-1 focus:ring-brand';
  const inputOk  = 'border-cobre/20 bg-surface-alt focus:border-brand focus:bg-surface';
  const inputErr = 'border-red-400 bg-red-50/20 focus:border-red-500 focus:ring-red-400';

  return (
    <div className="rounded-2xl border border-cobre/20 bg-surface p-6 shadow-sm">
      <h3 className="font-serif text-xl font-bold text-charcoal border-b border-cobre/15 pb-4">
        Resumen y datos del pedido
      </h3>

      {/* ── Resumen de montos ──────────────────────────────────── */}
      <div className="my-5 space-y-2.5 font-sans text-sm">
        <div className="flex items-center justify-between text-muted">
          <span>Subtotal</span>
          <span className="font-semibold text-charcoal">{formatearBs(total)}</span>
        </div>
        <div className="flex items-center justify-between text-muted">
          <span>Envío</span>
          <span className="font-semibold text-cobre text-xs">A coordinar según destino</span>
        </div>
        <div className="border-t border-cobre/15 pt-3 flex items-center justify-between">
          <span className="font-serif text-base font-bold text-charcoal">Total</span>
          <div className="text-right">
            <span className="font-sans text-xl font-bold text-brand">{formatearBs(total)}</span>
            <p className="text-[11px] text-muted">(envío a coordinar)</p>
          </div>
        </div>
      </div>

      {/* ── Formulario ────────────────────────────────────────── */}
      <form onSubmit={manejarFinalizarPedido} className="space-y-4 pt-2 border-t border-cobre/15">

        {/* Nombre */}
        <div>
          <label htmlFor="checkout-nombre" className="block font-sans text-xs font-bold text-charcoal mb-1">
            Nombre completo <span className="text-red-500">*</span>
          </label>
          <input
            id="checkout-nombre"
            type="text"
            value={formulario.nombre}
            onChange={(e) => manejarCambio('nombre', e.target.value)}
            placeholder="Ej. María Elena Fernández"
            className={`${inputBase} ${errores.nombre ? inputErr : inputOk}`}
          />
          {errores.nombre && (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-600 font-medium">
              <AlertCircle size={12} /> {errores.nombre}
            </p>
          )}
        </div>

        {/* Teléfono */}
        <div>
          <label htmlFor="checkout-telefono" className="block font-sans text-xs font-bold text-charcoal mb-1">
            Teléfono / WhatsApp <span className="text-red-500">*</span>
          </label>
          <input
            id="checkout-telefono"
            type="tel"
            value={formulario.telefono}
            onChange={(e) => manejarCambio('telefono', e.target.value)}
            placeholder="Ej. 78328419 o +591 78328419"
            className={`${inputBase} ${errores.telefono ? inputErr : inputOk}`}
          />
          {errores.telefono && (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-600 font-medium">
              <AlertCircle size={12} /> {errores.telefono}
            </p>
          )}
        </div>

        {/* Correo */}
        <div>
          <label htmlFor="checkout-correo" className="block font-sans text-xs font-bold text-charcoal mb-1">
            Correo electrónico{' '}
            <span className="text-muted text-[11px] font-normal">(opcional)</span>
          </label>
          <input
            id="checkout-correo"
            type="email"
            value={formulario.correo}
            onChange={(e) => manejarCambio('correo', e.target.value)}
            placeholder="Ej. maria@ejemplo.com"
            className={`${inputBase} ${errores.correo ? inputErr : inputOk}`}
          />
          {errores.correo && (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-600 font-medium">
              <AlertCircle size={12} /> {errores.correo}
            </p>
          )}
        </div>

        {/* ── SECCIÓN LUGAR DE ENVÍO ──────────────────────────── */}
        <div className="pt-1 space-y-3">
          <p className="font-sans text-xs font-bold text-charcoal uppercase tracking-wider">
            📍 Lugar de envío <span className="text-red-500">*</span>
          </p>

          {/* Ciudad */}
          <div>
            <label htmlFor="checkout-ciudad" className="block font-sans text-xs font-medium text-muted mb-1">
              Ciudad / Departamento <span className="text-red-500">*</span>
            </label>
            <select
              id="checkout-ciudad"
              value={formulario.ciudad}
              onChange={(e) => manejarCambio('ciudad', e.target.value)}
              className={`${inputBase} ${errores.ciudad ? inputErr : inputOk} cursor-pointer`}
            >
              {CIUDADES_BOLIVIA.map((op) => (
                <option key={op.value} value={op.value} disabled={op.value === ''}>
                  {op.label}
                </option>
              ))}
            </select>
            {errores.ciudad && (
              <p className="mt-1 flex items-center gap-1 text-xs text-red-600 font-medium">
                <AlertCircle size={12} /> {errores.ciudad}
              </p>
            )}
          </div>

          {/* Zona / Barrio */}
          <div>
            <label htmlFor="checkout-zona" className="block font-sans text-xs font-medium text-muted mb-1">
              Zona / Barrio{' '}
              <span className="text-muted text-[11px] font-normal">(opcional)</span>
            </label>
            <input
              id="checkout-zona"
              type="text"
              value={formulario.zona}
              onChange={(e) => manejarCambio('zona', e.target.value)}
              placeholder="Ej. Equipetrol Norte, Zona Sur, Villa Fátima…"
              className={`${inputBase} ${inputOk}`}
            />
          </div>

          {/* Dirección / Referencias */}
          <div>
            <label htmlFor="checkout-direccion" className="block font-sans text-xs font-medium text-muted mb-1">
              Dirección o referencias de entrega <span className="text-red-500">*</span>
            </label>
            <textarea
              id="checkout-direccion"
              rows={2}
              value={formulario.direccion}
              onChange={(e) => manejarCambio('direccion', e.target.value)}
              placeholder="Calle, número, entre calles, color de puerta, referencias…"
              className={`${inputBase} ${errores.direccion ? inputErr : inputOk} resize-none`}
            />
            {errores.direccion && (
              <p className="mt-1 flex items-center gap-1 text-xs text-red-600 font-medium">
                <AlertCircle size={12} /> {errores.direccion}
              </p>
            )}
          </div>
        </div>

        {/* ── Método de pago ──────────────────────────────────── */}
        <div className="pt-1">
          <label className="block font-sans text-xs font-bold text-charcoal mb-2">
            Método de pago <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => manejarCambio('metodoPago', 'efectivo')}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 font-sans text-xs font-bold transition-all cursor-pointer ${
                formulario.metodoPago === 'efectivo'
                  ? 'border-brand bg-surface-alt text-brand ring-2 ring-brand/20 shadow-sm'
                  : 'border-cobre/20 bg-surface text-muted hover:border-cobre/40'
              }`}
            >
              <Banknote size={16} />
              Efectivo
            </button>

            <button
              type="button"
              onClick={() => manejarCambio('metodoPago', 'qr')}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 font-sans text-xs font-bold transition-all cursor-pointer ${
                formulario.metodoPago === 'qr'
                  ? 'border-brand bg-surface-alt text-brand ring-2 ring-brand/20 shadow-sm'
                  : 'border-cobre/20 bg-surface text-muted hover:border-cobre/40'
              }`}
            >
              <QrCode size={16} />
              QR Simple
            </button>
          </div>
        </div>

        {/* ── Nota informativa ────────────────────────────────── */}
        <div className="rounded-xl border border-cobre/30 bg-surface-alt p-3.5 text-xs text-charcoal flex items-start gap-2.5">
          <ShieldCheck size={18} className="text-cobre shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong>Tu pedido será confirmado por WhatsApp.</strong> El pago no se realiza automáticamente en este sitio.
          </p>
        </div>

        {/* ── Botón Finalizar ─────────────────────────────────── */}
        <button
          type="submit"
          disabled={deshabilitado}
          className="w-full rounded-xl bg-brand hover:bg-brand-dark disabled:opacity-50 disabled:cursor-not-allowed py-4 px-6 font-sans text-sm font-bold text-white shadow-md hover:shadow-lg transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Finalizar pedido</span>
          <ArrowRight size={18} />
        </button>
      </form>
    </div>
  );
}
